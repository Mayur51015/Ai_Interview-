import zipfile
import io
import os

docx_path = os.path.join(os.path.dirname(__file__), 'sample_resume.docx')
with zipfile.ZipFile(docx_path, 'w', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.writestr(
        '[Content_Types].xml',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="xml" ContentType="application/xml"/>'
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
        '</Types>'
    )
    zf.writestr(
        'word/document.xml',
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        '<w:body>'
        '<w:p><w:r><w:t>Alex Smith</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Senior Full Stack Software Engineer with 8 years of React, Node.js, TypeScript, and Distributed Cloud Systems experience.</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Education: Bachelor of Science in Computer Science, 2018.</w:t></w:r></w:p>'
        '<w:p><w:r><w:t>Skills: React, Node.js, Express, MySQL, MongoDB, AWS, Docker, Kubernetes, CI/CD, System Design.</w:t></w:r></w:p>'
        '</w:body>'
        '</w:document>'
    )

print(f"Generated DOCX fixture at {docx_path}, size: {os.path.getsize(docx_path)} bytes")
