/* Source: UM 2026 undergraduate SATU brochure, pp. 2–3.
 * See docs/ACADEMIC_OPTIONS.md for scope and links.
 */
const CampusPulseAcademics = (() => {
    "use strict";

    const catalog = [
        ["Academy of Islamic Studies", [
            "Bachelor of Muamalat Management", "Bachelor of Shariah", "Bachelor of Usuluddin",
            "Bachelor of Al-Quran and Al-Hadith", "Bachelor of Shariah and Law", "Bachelor of Islamic Education"
        ]],
        ["Academy of Malay Studies", [
            "Bachelor of Malay Studies", "Bachelor of Professional Malay Language",
            "Bachelor of Malay Linguistics", "Bachelor of Malay Literature"
        ]],
        ["Faculty of Arts and Social Sciences", [
            "Bachelor of Arts Anthropology and Sociology", "Bachelor of Geography", "Bachelor of Arts English",
            "Bachelor of Environmental Studies", "Bachelor of Arts International and Strategic Studies",
            "Bachelor of Arts Southeast Asian Studies", "Bachelor of East Asian Studies",
            "Bachelor of Arts Indian Studies", "Bachelor of Arts Chinese Studies",
            "Bachelor of Social Administration", "Bachelor of Arts History", "Bachelor of Media Studies"
        ]],
        ["Faculty of Built Environment", [
            "Bachelor of Science in Architecture", "Bachelor of Building Surveying", "Bachelor of Quantity Surveying",
            "Bachelor of Real Estate", "Bachelor of Urban and Regional Planning"
        ]],
        ["Faculty of Business and Economics", [
            "Bachelor of Economics", "Bachelor in Accounting", "Bachelor of Business Administration", "Bachelor of Finance"
        ]],
        ["Faculty of Computer Science & Information Technology (FCSIT)", [
            "Bachelor of Computer Science (Computer System and Network)",
            "Bachelor of Computer Science (Artificial Intelligence)",
            "Bachelor of Computer Science (Information Systems)",
            "Bachelor of Computer Science (Software Engineering)",
            "Bachelor of Computer Science (Multimedia Computing)",
            "Bachelor of Computer Science (Data Science)"
        ]],
        ["Faculty of Creative Arts", [
            "Bachelor of Music", "Bachelor of Dance", "Bachelor of Drama", "Bachelor of Performing Arts"
        ]],
        ["Faculty of Dentistry", ["Bachelor of Dental Surgery"]],
        ["Faculty of Education", [
            "Bachelor of Counselling", "Bachelor of Education Teaching English as a Second Language",
            "Bachelor of Early Childhood Education"
        ]],
        ["Faculty of Engineering", [
            "Bachelor of Civil Engineering", "Bachelor of Biomedical Engineering", "Bachelor of Electrical Engineering",
            "Bachelor of Mechanical Engineering", "Bachelor of Chemical Engineering"
        ]],
        ["Faculty of Languages and Linguistics", [
            "Bachelor of Arabic Language and Linguistics", "Bachelor of Chinese Language and Linguistics",
            "Bachelor of English Language and Linguistics", "Bachelor of French Language and Linguistics",
            "Bachelor of German Language and Linguistics", "Bachelor of Italian Language and Linguistics",
            "Bachelor of Japanese Language and Linguistics", "Bachelor of Spanish Language and Linguistics",
            "Bachelor of Tamil Language and Linguistics"
        ]],
        ["Faculty of Law", ["Bachelor of Laws"]],
        ["Faculty of Medicine", [
            "Bachelor of Medicine & Bachelor of Surgery", "Bachelor of Biomedical Science", "Bachelor of Nursing Science"
        ]],
        ["Faculty of Pharmacy", ["Bachelor of Pharmacy with Honours"]],
        ["Faculty of Science", [
            "Bachelor of Actuarial Science", "Bachelor of Science in Applied Geology",
            "Bachelor of Science in Biochemistry", "Bachelor of Science in Biotechnology",
            "Bachelor of Science in Chemistry", "Bachelor of Science in Ecology and Biodiversity",
            "Bachelor of Science in Environmental Management", "Bachelor of Science in Mathematics",
            "Bachelor of Science in Physics", "Bachelor of Science in Statistics",
            "Bachelor of Science in Microbiology and Molecular Genetics", "Bachelor of Science with Education"
        ]],
        ["Faculty of Sports and Exercise Science", [
            "Bachelor of Sports Management", "Bachelor of Exercise Science"
        ]]
    ];

    function programmes(faculty) {
        const match = catalog.find(([name]) => name.toLowerCase() === (faculty || "").trim().toLowerCase());
        return match ? match[1] : catalog.flatMap((entry) => entry[1]);
    }

    return { faculties: catalog.map((entry) => entry[0]), programmes };
})();
