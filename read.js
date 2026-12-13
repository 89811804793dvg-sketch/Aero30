// Входной файл остаётся на устройстве. Для PDF сохраняем и пустые страницы,
// иначе ссылки на страницы оригинала в выжимке будут сдвинуты.
window.readPages = (() => {
  const maxBytes = 20 * 1024 * 1024, maxChars = 1600000, maxPages = 500;
  const tooLong = 'Больше 1,6 млн знаков. Разделите документ на несколько файлов.';
  const scan = 'Не найден текст. Для скана или фотографии сначала распознайте текст и сохраните документ заново.';
  class FileError extends Error {}
  function check(condition, message) {
    if (!condition) throw new FileError(message);
  }

  let pdfLibrary;
  async function loadPDF() {
    let lib, worker;
    try {
      if (typeof Promise.withResolvers !== 'function') throw new Error();
      lib = await import('./pdf.min.mjs');
      worker = new URL('./pdf.worker.min.mjs', document.baseURI).href;
    } catch {
      // Для статического сайта, где нет локального пакета PDF.js.
      const base = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/';
      lib = await import(base + 'pdf.min.mjs');
      worker = base + 'pdf.worker.min.mjs';
    }
    lib.GlobalWorkerOptions.workerSrc = worker;
    return lib;
  }

  async function pdfPages(bytes, progress) {
    progress('Открываю PDF…');
    let lib;
    try { lib = await (pdfLibrary ||= loadPDF()); }
    catch {
      pdfLibrary = null;
      throw new Error('Не удалось загрузить модуль PDF. Проверьте подключение или выберите текстовый файл.');
    }
    const pages = [];
    let task, length = 0;
    try {
      task = lib.getDocument({data: bytes, isEvalSupported: false, useWorkerFetch: false});
      const pdf = await task.promise;
      check(pdf.numPages <= maxPages, 'В PDF больше 500 страниц. Загрузите нужную часть отдельно.');
      for (let n = 1; n <= pdf.numPages; n++) {
        progress('Страница ' + n + ' из ' + pdf.numPages);
        const page = await pdf.getPage(n);
        const {items} = await page.getTextContent();
        let line = '';
        for (const item of items) {
          if (typeof item.str !== 'string') continue;
          // PDF.js добавляет пробельные элементы и помечает концы строк.
          line += item.str + (item.hasEOL ? '\n' : '');
          check(length + line.length <= maxChars, tooLong);
        }
        pages.push(line.trim());
        length += line.length;
        page.cleanup();
      }
    } catch (error) {
      if (error.name === 'PasswordException') throw new Error('PDF защищён паролем. Загрузите копию без пароля.');
      if (error instanceof FileError) throw error;
      throw new Error('Не удалось прочитать PDF. Проверьте файл или сохраните его в формате TXT.');
    } finally { await task?.destroy(); }
    return pages;
  }

  function decode(bytes) {
    if (bytes[0] === 255 && bytes[1] === 254) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 254 && bytes[1] === 255) return new TextDecoder('utf-16be').decode(bytes);
    check(!bytes.includes(0), 'Ожидался текстовый документ. Проверьте расширение файла.');
    try { return new TextDecoder('utf-8', {fatal:true}).decode(bytes); }
    catch { return new TextDecoder('windows-1251').decode(bytes); }
  }

  function htmlText(source) {
    // У содержимого template нет контекста просмотра. Не подключаем его к странице,
    // так что скрипты, изображения и внешние стили из документа не загружаются.
    const template = document.createElement('template');
    template.innerHTML = source;
    const fragment = template.content;
    fragment.querySelectorAll('script,style,title,template,iframe,noscript,object,svg,[hidden]').forEach(n => n.remove());
    fragment.querySelectorAll('br,hr').forEach(n => n.replaceWith('\n'));
    fragment.querySelectorAll('p,div,article,section,h1,h2,h3,h4,h5,h6,li,blockquote,pre,tr,td,th').forEach(n => {
      n.before(/^H[1-6]$/.test(n.tagName) ? '\n# ' : '\n');
      n.after('\n');
    });
    return fragment.textContent;
  }

  const badWord = 'Не удалось прочитать DOCX. Сохраните документ Word без пароля и повторите попытку.';
  async function wordXML(bytes) {
    // Читаем только основной текст DOCX по центральному каталогу ZIP32.
    // Остальные части архива, в том числе изображения и связи, не распаковываем.
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
    const u16 = offset => view.getUint16(offset, true);
    const u32 = offset => view.getUint32(offset, true);
    let end = bytes.length - 22;
    while (end >= Math.max(0, bytes.length - 65557) &&
      !(u32(end) === 0x06054b50 && end + 22 + u16(end+20) === bytes.length)) end--;
    check(end >= Math.max(0, bytes.length - 65557) && !u16(end+4) && !u16(end+6), badWord);
    let pos = u32(end+16);
    const count = u16(end+10);
    check(pos + u32(end+12) <= end && count < 65535, badWord);
    const decoder = new TextDecoder();
    for (let n = 0; n < count; n++) {
      check(pos + 46 <= end && u32(pos) === 0x02014b50, badWord);
      const nameLength = u16(pos+28);
      if (nameLength === 17 && decoder.decode(bytes.subarray(pos+46, pos+63)) === 'word/document.xml') {
        const method = u16(pos+10), offset = u32(pos+42);
        check(!(u16(pos+8) & 1) && (method === 0 || method === 8) &&
          offset + 30 <= pos && u32(offset) === 0x04034b50, badWord);
        const start = offset + 30 + u16(offset+26) + u16(offset+28);
        const stop = start + u32(pos+20), size = u32(pos+24);
        check(stop <= pos, badWord);
        check(size <= maxBytes, 'Распакованный текст DOCX превышает 20 МБ. Разделите документ на части.');
        const data = bytes.subarray(start,stop);
        if (!method) {
          check(data.length === size, badWord);
          return data;
        }
        let unzip;
        try { unzip = new DecompressionStream('deflate-raw'); }
        catch { throw new FileError('Этот браузер не поддерживает DOCX. Обновите его или сохраните файл в TXT.'); }
        const reader = new Blob([data]).stream().pipeThrough(unzip).getReader();
        const output = new Uint8Array(size);
        let written = 0;
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          if (written + value.length > size) {
            await reader.cancel();
            throw new Error(badWord);
          }
          output.set(value, written);
          written += value.length;
        }
        check(written === size, badWord);
        return output;
      }
      pos += 46 + nameLength + u16(pos+30) + u16(pos+32);
    }
    throw new Error(badWord);
  }

  async function wordText(bytes) {
    let data;
    try { data = await wordXML(bytes); }
    catch (error) {
      if (error instanceof FileError) throw error;
      throw new Error(badWord);
    }
    const xml = decode(data);
    check(!/<!DOCTYPE|<!ENTITY/i.test(xml), badWord);
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    check(doc.documentElement.localName === 'document' && !doc.querySelector('parsererror'), badWord);
    const ns = doc.documentElement.namespaceURI;
    let content = '';
    const nodes = doc.getElementsByTagNameNS(ns, '*');
    for (const node of nodes) {
      switch (node.localName) {
        case 'p': case 'br': case 'cr': content += '\n'; break;
        case 'tab': content += ' '; break;
        case 'pStyle':
          if (/^(heading|заголовок)\s*[1-9]$/i.test(node.getAttributeNS(ns,'val'))) content += '# ';
          break;
        case 't': content += node.textContent; break;
      }
      check(content.length <= maxChars, tooLong);
    }
    return content;
  }

  return async function readPages(file, onProgress = () => {}) {
    check(file, 'Сначала выберите файл.');
    check(file.size > 0, 'Файл пуст.');
    check(file.size <= maxBytes, 'Файл больше 20 МБ. Загрузите нужную часть отдельно.');
    const ext = /\.(pdf|docx|txt|md|html?)$/i.exec(file.name)?.[1].toLowerCase();
    check(ext, 'Поддерживаются PDF, DOCX, TXT, MD, HTML и HTM.');
    onProgress('Читаю файл…');
    let bytes, pages;
    try { bytes = new Uint8Array(await file.arrayBuffer()); }
    catch { throw new Error('Файл недоступен. Выберите его заново.'); }
    if (ext === 'pdf') pages = await pdfPages(bytes, onProgress);
    else {
      let text = ext === 'docx' ? await wordText(bytes) : decode(bytes);
      if (ext.startsWith('htm')) text = htmlText(text);
      text = text.replace(/\r\n?/g, '\n').trim();
      check(text.length <= maxChars, tooLong);
      pages = [text];
    }
    check(pages.some(page => /\p{L}{2}/u.test(page)), scan);
    return pages;
  };
})();
