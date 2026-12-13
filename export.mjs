import { crc32, deflateRawSync } from 'node:zlib';

// ZIP32 for the six fixed DOCX parts. All names are internal ASCII constants.
function zip(parts) {
  const files = [], index = [];
  let offset = 0;
  for (const [path, xml] of Object.entries(parts)) {
    const name = Buffer.from(path);
    const data = Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + xml);
    const compressed = deflateRawSync(data);
    const entry = Buffer.alloc(30);
    entry.writeUInt32LE(0x04034b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(8, 8); // DEFLATE
    entry.writeUInt16LE(0x21, 12); // 1980-01-01, fixed for repeat downloads
    entry.writeUInt32LE(crc32(data), 14);
    entry.writeUInt32LE(compressed.length, 18);
    entry.writeUInt32LE(data.length, 22);
    entry.writeUInt16LE(name.length, 26);
    files.push(entry, name, compressed);

    const record = Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50, 0);
    record.writeUInt16LE(20, 4);
    entry.copy(record, 6, 4, 30);
    record.writeUInt32LE(offset, 42);
    index.push(record, name);
    offset += entry.length + name.length + compressed.length;
  }
  const directory = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(index.length / 2, 8);
  end.writeUInt16LE(index.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, directory, end]);
}

const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
const relationships = entries =>
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  entries.map(([type, target]) =>
    `<Relationship Id="${type}" Type="${rel}/${type}" Target="${target}"/>`
  ).join('') + '</Relationships>';

const types = `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="${mime}document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="${mime}styles+xml"/>
  <Override PartName="/word/footer1.xml" ContentType="${mime}footer+xml"/>
</Types>`;

const styles = `<w:styles xmlns:w="${word}">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr><w:widowControl/><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr>
    <w:rPr>
      <w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>
      <w:color w:val="000000"/><w:sz w:val="24"/><w:lang w:val="ru-RU"/>
    </w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Title">
    <w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:keepLines/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="36"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Subtitle">
    <w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
    <w:pPr><w:keepNext/><w:keepLines/><w:spacing w:after="200"/></w:pPr>
    <w:rPr><w:i/><w:color w:val="425A6B"/><w:sz w:val="22"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>
    <w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240"/><w:outlineLvl w:val="0"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="30"/></w:rPr>
  </w:style>
  <w:style w:type="character" w:styleId="Locator">
    <w:name w:val="Страница источника"/>
    <w:rPr><w:i/><w:color w:val="425A6B"/><w:sz w:val="21"/></w:rPr>
  </w:style>
</w:styles>`;

const footer = `<w:ftr xmlns:w="${word}"><w:p>
  <w:pPr><w:jc w:val="center"/></w:pPr>
  <w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple>
</w:p></w:ftr>`;

// User data is only written to escaped text nodes, never fields, paths or attributes.
function escapeText(value) {
  return String(value ?? '').toWellFormed()
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function paragraph(style, text, page) {
  const locator = Number.isSafeInteger(page) && page > 0
    ? `<w:r><w:rPr><w:rStyle w:val="Locator"/></w:rPr><w:t> (с. ${page})</w:t></w:r>`
    : '';
  return `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>` +
    `<w:r><w:t xml:space="preserve">${escapeText(text)}</w:t></w:r>${locator}</w:p>`;
}

export function docx(order, rows) {
  const isPdf = /\.pdf$/i.test(order.name);
  const title = order.detail === 'short' ? 'Краткая выжимка' : 'Подробная выжимка';
  const source = 'Из файла «' + order.name + '»' + (isPdf ? '. В скобках указаны страницы исходного PDF.' : '');
  const body = [paragraph('Title', title), paragraph('Subtitle', source)];
  let heading = '';
  for (const row of rows) {
    if (row.title && row.title !== heading) body.push(paragraph('Heading1', row.title));
    heading = row.title;
    body.push(paragraph('Normal', row.text, isPdf ? row.page : undefined));
  }
  const document = `<w:document xmlns:w="${word}" xmlns:r="${rel}"><w:body>
    ${body.join('')}
    <w:sectPr>
      <w:footerReference w:type="default" r:id="footer"/>
      <w:pgSz w:w="12240" w:h="15840"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body></w:document>`;
  return zip({
    '[Content_Types].xml': types,
    '_rels/.rels': relationships([['officeDocument', 'word/document.xml']]),
    'word/document.xml': document,
    'word/_rels/document.xml.rels': relationships([['styles', 'styles.xml'], ['footer', 'footer1.xml']]),
    'word/styles.xml': styles,
    'word/footer1.xml': footer
  });
}
