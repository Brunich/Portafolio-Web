export type Lang = 'es' | 'en';

// Textos generales de la portada; los de cada proyecto están en professional-content.ts.
export const copy = {
  es: {
    view:'Ver proyectos', location:'Monterrey, México',
    pause:'Pausar movimiento', play:'Activar movimiento', skip:'Ir al contenido',
    timelineTitle:'Experiencia y formación', learning:'Formación complementaria',
    languages:'Español nativo · Inglés fluido · Portugués competente',
    experience:[
      {year:'2026',role:'Diseño y soporte de páginas web',org:'Pequeñas empresas',text:'Web y app de La Casa del Ángel, residencia en Celaya: diseño, publicación y soporte.'},
      {year:'2024',role:'Tutoría de programación y bases de datos',org:'UANL',text:'Diagnóstico de errores, consultas SQL y apoyo en C, C# y JavaScript.'},
      {year:'2023',role:'Desarrollo de software y soporte de sistemas',org:'UANL · Asistente',text:'Validación de actualizaciones, reproducción de defectos y revisión de flujos de datos.'}
    ]
  },
  en: {
    view:'View projects', location:'Monterrey, Mexico',
    pause:'Pause motion', play:'Enable motion', skip:'Skip to content',
    timelineTitle:'Experience & education', learning:'Additional education',
    languages:'Native Spanish · Fluent English · Proficient Portuguese',
    experience:[
      {year:'2026',role:'Website design & support',org:'Small businesses',text:'Website and app for La Casa del Ángel, a residence in Celaya: design, launch and support.'},
      {year:'2024',role:'Programming & database tutoring',org:'UANL',text:'Debugging help, SQL queries and support in C, C# and JavaScript.'},
      {year:'2023',role:'Software development & systems support',org:'UANL · Assistant',text:'Testing updates, reproducing defects and reviewing data flows.'}
    ]
  }
};

export const certificates = [
  {year:'2022',title:'CS50: Introduction to Computer Science',org:'Harvard University · edX',url:'https://certificates.cs50.io/8590ae67-a83c-4298-b4b3-1397e755e729.pdf?size=letter'},
  {year:'2020',title:'Data Science: R Basics',org:'Harvard University · edX',url:'https://courses.edx.org/certificates/1b0fd645690b49619ee98bf7973b1fec'},
  {year:'2022',title:'Introduction to Corporate Finance',org:'Columbia University · edX',url:'https://courses.edx.org/certificates/d74d4b37ef1d4d5582485b64be41537e'}
];
