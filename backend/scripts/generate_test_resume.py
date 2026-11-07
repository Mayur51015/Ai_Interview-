from fpdf import FPDF

def create_resume_pdf(filename, name, role, email, phone, skills, experience, education):
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=16, style='B')
    pdf.cell(w=190, h=10, text=name, new_x="LMARGIN", new_y="NEXT")
    
    pdf.set_font("Helvetica", size=10)
    contact = f"{email} | {phone} | San Francisco, CA | linkedin.com/in/{name.lower().replace(' ', '')}"
    pdf.cell(w=190, h=7, text=contact, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)

    pdf.set_font("Helvetica", size=12, style='B')
    pdf.cell(w=190, h=8, text="PROFESSIONAL SUMMARY", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=10)
    summary = f"Dedicated and innovative {role} with extensive experience architecting high-availability cloud applications, leading cross-functional teams, and optimizing distributed databases. Demonstrated track record delivering scalable solutions with 99.9% uptime."
    pdf.multi_cell(w=190, h=5, text=summary)
    pdf.ln(3)

    pdf.set_font("Helvetica", size=12, style='B')
    pdf.cell(w=190, h=8, text="TECHNICAL SKILLS", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=10)
    pdf.multi_cell(w=190, h=5, text=f"Languages & Frameworks: {skills}")
    pdf.multi_cell(w=190, h=5, text="Developer Tools & Platforms: Docker, Kubernetes, AWS, Git, GitHub, Postman, Linux, CI/CD, Redis")
    pdf.multi_cell(w=190, h=5, text="Soft Skills: Technical Leadership, Cross-functional Collaboration, Agile Mentorship, Strategic Planning")
    pdf.ln(3)

    pdf.set_font("Helvetica", size=12, style='B')
    pdf.cell(w=190, h=8, text="WORK EXPERIENCE", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=10)
    for exp in experience:
        pdf.set_font("Helvetica", size=10, style='B')
        pdf.cell(w=190, h=6, text=exp['header'], new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", size=10)
        for bullet in exp['bullets']:
            pdf.multi_cell(w=190, h=5, text=f"- {bullet}")
        pdf.ln(2)

    pdf.set_font("Helvetica", size=12, style='B')
    pdf.cell(w=190, h=8, text="EDUCATION", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", size=10)
    pdf.multi_cell(w=190, h=5, text=education)

    pdf.output(filename)
    print(f"Generated {filename}")

if __name__ == '__main__':
    v1_experience = [
        {
            'header': "Senior Full Stack Engineer | Apex Cloud Solutions (2022 - Present)",
            'bullets': [
                "Architected event-driven microservices handling 250k daily active users with 99.99% reliability.",
                "Engineered Redis caching layer and optimized PostgreSQL query indexes, reducing p99 API latency by 42%.",
                "Spearheaded cloud migration from on-premise infrastructure to AWS, achieving $65,000 annual cost savings."
            ]
        },
        {
            'header': "Software Engineer | TechVentures Labs (2020 - 2022)",
            'bullets': [
                "Built responsive React web applications and REST APIs in Node.js and Express.",
                "Automated end-to-end testing suites using Jest and Cypress, elevating test coverage from 55% to 92%."
            ]
        }
    ]

    create_resume_pdf(
        "test_resume_v1.pdf",
        "Priya Sharma",
        "Full Stack Developer",
        "priya.sharma@testtech.com",
        "+1-415-555-0182",
        "JavaScript, TypeScript, Python, React.js, Node.js, Express.js, PostgreSQL, MongoDB, GraphQL",
        v1_experience,
        "Bachelor of Science in Computer Science | Stanford University (2020) | CGPA: 3.85"
    )

    v2_experience = v1_experience + [
        {
            'header': "Lead Cloud Architect | NextGen Distributed Systems (2024 - Present)",
            'bullets': [
                "Directed engineering strategy for multi-region Kubernetes deployments scaling to 1.2M users.",
                "Implemented Go gRPC microservices delivering 4x throughput increase over legacy HTTP endpoints."
            ]
        }
    ]

    create_resume_pdf(
        "test_resume_v2.pdf",
        "Priya Sharma",
        "Full Stack Developer",
        "priya.sharma@testtech.com",
        "+1-415-555-0182",
        "JavaScript, TypeScript, Python, Go, React.js, Node.js, Express.js, Next.js, PostgreSQL, MongoDB, Redis, GraphQL, Docker, Kubernetes, AWS",
        v2_experience,
        "Bachelor of Science in Computer Science | Stanford University (2020) | CGPA: 3.85\nAWS Certified Solutions Architect Professional (2024)"
    )
