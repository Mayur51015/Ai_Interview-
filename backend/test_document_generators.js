const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');

async function createValidDocx(content = '') {
  const text = content || 'Priya Sharma\nEmail: priya.sharma@testtech.com\nExperience: Software Engineer\nSkills: React, Node.js, Python, MySQL';
  const zip = new JSZip();

  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);

  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);

  const paragraphs = text
    .split('\n')
    .map((line) => `<w:p><w:r><w:t>${line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</w:t></w:r></w:p>`)
    .join('');

  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${paragraphs}</w:body>
</w:document>`);

  return zip.generateAsync({ type: 'nodebuffer' });
}

function createValidPdf(textLines) {
  const lines = Array.isArray(textLines)
    ? textLines
    : (typeof textLines === 'string' ? textLines.split('\n') : []);
  const streamLines = lines.map((line, idx) => {
    const escaped = line.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    if (idx === 0) return `72 720 Td (${escaped}) Tj`;
    return `0 -18 Td (${escaped}) Tj`;
  });

  const streamContent = `BT\n/F1 11 Tf\n${streamLines.join('\n')}\nET\n`;
  const streamLength = Buffer.byteLength(streamContent, 'utf-8');

  let body = `%PDF-1.4\n`;
  const offsets = [];

  // Obj 1: Catalog
  offsets[1] = Buffer.byteLength(body, 'binary');
  body += `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;

  // Obj 2: Pages
  offsets[2] = Buffer.byteLength(body, 'binary');
  body += `2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n`;

  // Obj 3: Page
  offsets[3] = Buffer.byteLength(body, 'binary');
  body += `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`;

  // Obj 4: Font
  offsets[4] = Buffer.byteLength(body, 'binary');
  body += `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;

  // Obj 5: Stream
  offsets[5] = Buffer.byteLength(body, 'binary');
  body += `5 0 obj\n<< /Length ${streamLength} >>\nstream\n${streamContent}endstream\nendobj\n`;

  const xrefOffset = Buffer.byteLength(body, 'binary');

  // Xref table: each entry must be exactly 20 bytes (e.g. "0000000000 65535 f \r\n")
  let xref = `xref\n0 6\n`;
  xref += `0000000000 65535 f \r\n`;
  for (let i = 1; i <= 5; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \r\n`;
  }

  const trailer = `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(body + xref + trailer, 'binary');
}

module.exports = {
  createValidDocx,
  createValidPdf,
};
