import os

pdf_path = os.path.join(os.path.dirname(__file__), 'sample_resume.pdf')

def generate_pdf():
    header = b"%PDF-1.4\n"
    
    text = (
        b"Alex Smith - Senior Software Engineer Resume. "
        b"Extensive 8 years experience building scalable enterprise distributed systems, "
        b"REST APIs, React frontends, Node.js microservices, Docker, Kubernetes, CI/CD pipelines, "
        b"and database architectures with PostgreSQL, MySQL, and MongoDB."
    )
    
    stream_content = b"BT\n/F1 12 Tf\n50 700 Td\n(" + text + b") Tj\nET\n"
    stream_len = str(len(stream_content)).encode('ascii')
    
    obj1 = b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"
    obj2 = b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n"
    obj3 = b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n"
    obj4 = b"4 0 obj\n<< /Length " + stream_len + b" >>\nstream\n" + stream_content + b"endstream\nendobj\n"
    obj5 = b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n"
    
    pos1 = len(header)
    pos2 = pos1 + len(obj1)
    pos3 = pos2 + len(obj2)
    pos4 = pos3 + len(obj3)
    pos5 = pos4 + len(obj4)
    
    xref_offset = pos5 + len(obj5)
    
    xref = (
        b"xref\n"
        b"0 6\n"
        b"0000000000 65535 f \n"
        + f"{pos1:010d} 00000 n \n".encode('ascii')
        + f"{pos2:010d} 00000 n \n".encode('ascii')
        + f"{pos3:010d} 00000 n \n".encode('ascii')
        + f"{pos4:010d} 00000 n \n".encode('ascii')
        + f"{pos5:010d} 00000 n \n".encode('ascii')
    )
    
    trailer = (
        b"trailer\n"
        b"<< /Size 6 /Root 1 0 R >>\n"
        b"startxref\n"
        + str(xref_offset).encode('ascii')
        + b"\n%%EOF\n"
    )
    
    pdf_bytes = header + obj1 + obj2 + obj3 + obj4 + obj5 + xref + trailer
    
    with open(pdf_path, 'wb') as f:
        f.write(pdf_bytes)
    print(f"Generated PDF fixture at {pdf_path}, size: {len(pdf_bytes)} bytes")

generate_pdf()
