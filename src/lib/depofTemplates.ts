// Depof · Plantillas: 25 tipos de web + 10 juegos, × 6 estilos = 210 plantillas profesionales y funcionales.
// Cada plantilla genera index.html + style.css + script.js listos para editar en el espacio.

import { GAME_KINDS, buildGame } from "@/lib/depofGames";

export type TemplateFiles = { "index.html": string; "style.css": string; "script.js": string };
export type TemplateStyle = { id: string; name: string; bg: string; surface: string; text: string; muted: string; primary: string; accent: string; radius: string; font: string; heading: string };
export type TemplateKind = {
  id: string; name: string; group: string; emoji: string; brand: string; tagline: string; hero: string; cta: string;
  feature: "shop" | "menu" | "portfolio" | "pricing" | "schedule" | "booking" | "listings" | "courses" | "event" | "rooms" | "blog" | "game";
  game?: string;
  items: { title: string; text: string; price?: number | undefined; tag: string }[];
};
export type DepofTemplate = { id: string; name: string; group: string; emoji: string; kind: TemplateKind; style: TemplateStyle; description: string };

export const TEMPLATE_STYLES: TemplateStyle[] = [
  { id: "noche", name: "Noche elegante", bg: "#0b0d12", surface: "#151922", text: "#f4f6fb", muted: "#9aa3b5", primary: "#7c5cff", accent: "#22d3ee", radius: "16px", font: "'Inter', system-ui, sans-serif", heading: "'Space Grotesk', 'Inter', sans-serif" },
  { id: "minimal", name: "Minimal claro", bg: "#ffffff", surface: "#f5f5f4", text: "#18181b", muted: "#6b7280", primary: "#111827", accent: "#f97316", radius: "10px", font: "'Inter', system-ui, sans-serif", heading: "'Inter', system-ui, sans-serif" },
  { id: "vibrante", name: "Vibrante", bg: "#fff7ed", surface: "#ffffff", text: "#1c1917", muted: "#78716c", primary: "#e11d48", accent: "#f59e0b", radius: "22px", font: "'Poppins', system-ui, sans-serif", heading: "'Poppins', system-ui, sans-serif" },
  { id: "pastel", name: "Pastel suave", bg: "#f6f3ff", surface: "#ffffff", text: "#2e2a47", muted: "#7a7494", primary: "#8b5cf6", accent: "#34d399", radius: "20px", font: "'Nunito', system-ui, sans-serif", heading: "'Nunito', system-ui, sans-serif" },
  { id: "corporativo", name: "Corporativo", bg: "#f8fafc", surface: "#ffffff", text: "#0f172a", muted: "#64748b", primary: "#1d4ed8", accent: "#0ea5e9", radius: "8px", font: "'Inter', system-ui, sans-serif", heading: "'Montserrat', 'Inter', sans-serif" },
  { id: "lujo", name: "Lujo dorado", bg: "#0f0e0c", surface: "#1a1814", text: "#f5efe3", muted: "#b3a68c", primary: "#d4af37", accent: "#e8d9a8", radius: "4px", font: "'Lato', system-ui, sans-serif", heading: "'Playfair Display', Georgia, serif" },
];

const it = (title: string, text: string, tag: string, price?: number) => ({ title, text, tag, price });

export const TEMPLATE_KINDS: TemplateKind[] = [
  { id: "tienda-ropa", name: "Tienda de ropa", group: "Tiendas", emoji: "👗", brand: "Moda Urbana", tagline: "Ropa con estilo para cada día", hero: "Nueva colección de temporada con envío gratis desde S/ 150.", cta: "Ver colección", feature: "shop",
    items: [it("Casaca denim", "Corte clásico, algodón resistente.", "Hombre", 159), it("Vestido lino", "Fresco y ligero para el verano.", "Mujer", 189), it("Polo básico", "Pack de colores esenciales.", "Hombre", 49), it("Blusa satinada", "Elegante para la oficina.", "Mujer", 99), it("Zapatillas urbanas", "Comodidad todo el día.", "Calzado", 229), it("Mochila canvas", "Espacio para tu laptop.", "Accesorios", 139)] },
  { id: "tienda-tech", name: "Tienda de tecnología", group: "Tiendas", emoji: "🎧", brand: "TecnoPlus", tagline: "Lo último en tecnología al mejor precio", hero: "Audífonos, gadgets y accesorios con garantía de 12 meses.", cta: "Comprar ahora", feature: "shop",
    items: [it("Audífonos ANC", "Cancelación de ruido activa.", "Audio", 399), it("Smartwatch Pro", "Salud y notificaciones.", "Wearables", 549), it("Parlante portátil", "Resistente al agua IPX7.", "Audio", 259), it("Cargador 65W", "Carga rápida USB-C.", "Accesorios", 119), it("Teclado mecánico", "Switches silenciosos.", "PC", 329), it("Mouse inalámbrico", "Batería de 70 días.", "PC", 149)] },
  { id: "restaurante", name: "Restaurante", group: "Comida", emoji: "🍽️", brand: "Sabor Criollo", tagline: "Cocina peruana con alma de casa", hero: "Platos de autor con ingredientes frescos del mercado cada mañana.", cta: "Reservar mesa", feature: "menu",
    items: [it("Ceviche clásico", "Pesca del día, leche de tigre y camote.", "Entradas", 42), it("Causa limeña", "Papa amarilla, pollo y palta.", "Entradas", 28), it("Lomo saltado", "Al wok con papas nativas.", "Fondos", 52), it("Ají de gallina", "Cremoso, con arroz y huevo.", "Fondos", 38), it("Suspiro limeño", "Manjar y merengue al oporto.", "Postres", 18), it("Chicha morada", "Jarra natural de la casa.", "Bebidas", 16)] },
  { id: "cafeteria", name: "Cafetería", group: "Comida", emoji: "☕", brand: "Café Aroma", tagline: "Café de especialidad tostado en casa", hero: "Granos de origen peruano, pastelería artesanal y wifi gratis.", cta: "Ver carta", feature: "menu",
    items: [it("Espresso", "Origen Chanchamayo.", "Cafés", 8), it("Capuccino", "Leche texturizada y cacao.", "Cafés", 12), it("Cold brew", "Infusión en frío 18 horas.", "Fríos", 14), it("Frappé de caramelo", "Con crema batida.", "Fríos", 16), it("Croissant de mantequilla", "Horneado cada mañana.", "Pastelería", 9), it("Cheesecake de maracuyá", "Receta de la casa.", "Pastelería", 15)] },
  { id: "portafolio", name: "Portafolio personal", group: "Creativos", emoji: "🎨", brand: "Lucía Rivera", tagline: "Diseñadora UX/UI y desarrolladora", hero: "Creo productos digitales claros, accesibles y bonitos.", cta: "Ver proyectos", feature: "portfolio",
    items: [it("App bancaria", "Rediseño completo de la experiencia móvil.", "UX"), it("Marca café", "Identidad visual y empaques.", "Branding"), it("Dashboard SaaS", "Panel de métricas en tiempo real.", "UI"), it("Tienda online", "E-commerce con checkout en 2 pasos.", "Web"), it("Ilustraciones", "Serie editorial para revista.", "Branding"), it("Landing fintech", "Conversión +38% en 3 meses.", "Web")] },
  { id: "agencia", name: "Agencia digital", group: "Creativos", emoji: "🚀", brand: "Impulso Studio", tagline: "Hacemos crecer marcas en internet", hero: "Estrategia, diseño y marketing digital con resultados medibles.", cta: "Cotizar proyecto", feature: "portfolio",
    items: [it("Campaña retail", "+120% en ventas online.", "Marketing"), it("Web corporativa", "Sitio multilenguaje para minera.", "Web"), it("Rebranding", "Nueva identidad para cadena de gimnasios.", "Branding"), it("App delivery", "Diseño y desarrollo end-to-end.", "Web"), it("Social media", "Contenido mensual para 5 redes.", "Marketing"), it("Video producto", "Spot publicitario 30s.", "Branding")] },
  { id: "saas", name: "Startup SaaS", group: "Negocios", emoji: "💡", brand: "FlowDesk", tagline: "Organiza a tu equipo en un solo lugar", hero: "Tareas, chat y documentos conectados. Empieza gratis hoy.", cta: "Probar gratis", feature: "pricing",
    items: [it("Básico", "Hasta 3 personas, 5 proyectos.", "plan", 0), it("Pro", "Equipos de hasta 20, proyectos ilimitados.", "plan", 39), it("Empresa", "Seguridad avanzada y soporte 24/7.", "plan", 99), it("Automatizaciones", "Ahorra horas con flujos automáticos.", "feature"), it("Integraciones", "Conecta con más de 50 apps.", "feature"), it("Reportes", "Métricas del equipo en tiempo real.", "feature")] },
  { id: "gimnasio", name: "Gimnasio", group: "Salud y deporte", emoji: "🏋️", brand: "Power Gym", tagline: "Entrena fuerte, vive mejor", hero: "Máquinas modernas, clases grupales y entrenadores certificados.", cta: "Prueba gratis", feature: "schedule",
    items: [it("Spinning", "Lunes · 7:00 · Sala 1", "Lunes"), it("Crossfit", "Lunes · 19:00 · Box", "Lunes"), it("Yoga", "Martes · 8:00 · Sala 2", "Martes"), it("Funcional", "Miércoles · 18:00 · Sala 1", "Miércoles"), it("Boxeo", "Jueves · 20:00 · Ring", "Jueves"), it("Zumba", "Viernes · 19:00 · Sala 2", "Viernes")] },
  { id: "clinica", name: "Clínica dental", group: "Salud y deporte", emoji: "🦷", brand: "Sonrisa Sana", tagline: "Tu sonrisa en las mejores manos", hero: "Odontología integral con tecnología digital y atención sin dolor.", cta: "Agendar cita", feature: "booking",
    items: [it("Limpieza dental", "Profilaxis y destartraje.", "30 min", 80), it("Blanqueamiento", "Resultados desde la primera sesión.", "60 min", 450), it("Ortodoncia", "Brackets y alineadores.", "45 min", 150), it("Implantes", "Evaluación con tomografía.", "60 min", 200), it("Endodoncia", "Tratamiento de conducto.", "90 min", 350), it("Odontopediatría", "Atención para niños.", "30 min", 90)] },
  { id: "inmobiliaria", name: "Inmobiliaria", group: "Negocios", emoji: "🏡", brand: "Hogar Ideal", tagline: "Encuentra la casa de tus sueños", hero: "Departamentos y casas verificadas en las mejores zonas.", cta: "Buscar propiedades", feature: "listings",
    items: [it("Depa en Miraflores", "2 dorm · 85 m² · vista al mar", "2", 520000), it("Casa en La Molina", "4 dorm · 240 m² · jardín", "4", 1250000), it("Loft en Barranco", "1 dorm · 55 m² · terraza", "1", 380000), it("Depa en San Isidro", "3 dorm · 120 m² · cochera", "3", 890000), it("Dúplex en Surco", "3 dorm · 150 m² · piscina", "3", 760000), it("Estudio en Lince", "1 dorm · 40 m² · amoblado", "1", 245000)] },
  { id: "academia", name: "Academia online", group: "Educación", emoji: "🎓", brand: "Aprende+", tagline: "Cursos prácticos con certificado", hero: "Aprende a tu ritmo con profesores expertos y proyectos reales.", cta: "Ver cursos", feature: "courses",
    items: [it("Diseño web desde cero", "HTML, CSS y responsive.", "Programación", 89), it("JavaScript moderno", "ES2024, async y APIs.", "Programación", 119), it("Marketing digital", "Ads, SEO y contenido.", "Marketing", 99), it("Excel avanzado", "Tablas dinámicas y macros.", "Negocios", 69), it("Fotografía con celular", "Composición y edición.", "Creatividad", 59), it("Inglés para negocios", "Conversación y correos.", "Idiomas", 79)] },
  { id: "boda", name: "Boda y eventos", group: "Eventos", emoji: "💍", brand: "Ana & Diego", tagline: "Nos casamos y queremos celebrarlo contigo", hero: "Sábado 14 de noviembre · Hacienda Los Ficus · Lima", cta: "Confirmar asistencia", feature: "event",
    items: [it("Ceremonia", "16:00 · Capilla de la hacienda", "Programa"), it("Cóctel", "17:30 · Jardín principal", "Programa"), it("Cena", "19:30 · Salón de cristal", "Programa"), it("Fiesta", "21:00 · ¡A bailar!", "Programa"), it("Hospedaje", "Hoteles cercanos con tarifa especial.", "Info"), it("Mesa de regalos", "Cuenta y lista en tienda.", "Info")] },
  { id: "hotel", name: "Hotel boutique", group: "Turismo", emoji: "🏨", brand: "Casa Andina Boutique", tagline: "Descanso con vista a los Andes", hero: "Habitaciones de diseño, desayuno incluido y spa.", cta: "Reservar", feature: "rooms",
    items: [it("Habitación estándar", "Cama queen · 25 m²", "Estándar", 220), it("Habitación superior", "Cama king · balcón", "Superior", 320), it("Suite junior", "Sala de estar · jacuzzi", "Suite", 480), it("Suite presidencial", "Terraza panorámica", "Suite", 850), it("Familiar", "2 camas dobles · 40 m²", "Familiar", 390), it("Cabaña", "Chimenea y jardín privado", "Familiar", 560)] },
  { id: "blog", name: "Blog y revista", group: "Contenido", emoji: "📰", brand: "Crónica Viva", tagline: "Historias que inspiran", hero: "Viajes, cultura y tecnología contados con calma.", cta: "Leer artículos", feature: "blog",
    items: [it("10 rincones secretos de Cusco", "Lugares que pocos turistas conocen.", "Viajes"), it("Cómo empezar a invertir", "Guía simple para principiantes.", "Finanzas"), it("La IA en tu día a día", "Herramientas útiles y gratis.", "Tecnología"), it("Recetas de la abuela", "Sabores que no se olvidan.", "Cultura"), it("Trabajo remoto feliz", "Rutinas para ser productivo.", "Tecnología"), it("Ruta del café peruano", "De la chacra a tu taza.", "Viajes")] },
  { id: "barberia", name: "Barbería y belleza", group: "Servicios", emoji: "💈", brand: "Barber Kings", tagline: "Cortes clásicos y modernos", hero: "Reserva tu turno en segundos y olvídate de esperar.", cta: "Reservar turno", feature: "booking",
    items: [it("Corte clásico", "Tijera y máquina.", "30 min", 35), it("Fade moderno", "Degradado perfecto.", "40 min", 45), it("Barba completa", "Toalla caliente y perfilado.", "25 min", 30), it("Corte + barba", "El combo favorito.", "60 min", 70), it("Tinte", "Color y cobertura de canas.", "45 min", 60), it("Facial", "Limpieza y mascarilla.", "30 min", 50)] },  { id: "libreria", name: "Librería y papelería", group: "Tiendas", emoji: "📚", brand: "Papel & Letras", tagline: "Ideas, historias y creatividad en un solo lugar", hero: "Libros, cuadernos y materiales para aprender y crear.", cta: "Explorar catálogo", feature: "shop",
    items: [it("Novela de aventuras", "Una historia para perderse en otros mundos.", "Libros", 49), it("Cuaderno premium", "Papel de alta calidad y tapa dura.", "Papelería", 28), it("Set de marcadores", "Colores vivos para ilustrar y estudiar.", "Arte", 35), it("Agenda anual", "Organiza tus proyectos y tus ideas.", "Papelería", 42), it("Libro de ciencia", "Conceptos explicados de forma sencilla.", "Libros", 59), it("Kit de dibujo", "Lápices, goma y bloc de bocetos.", "Arte", 64)] },
  { id: "veterinaria", name: "Veterinaria", group: "Servicios", emoji: "🐾", brand: "Huellitas Centro Veterinario", tagline: "Cuidado y bienestar para tus mascotas", hero: "Atención veterinaria, prevención y acompañamiento para cada etapa.", cta: "Solicitar cita", feature: "booking",
    items: [it("Consulta general", "Revisión y orientación veterinaria.", "Consultas", 60), it("Vacunación", "Plan preventivo según evaluación.", "Prevención", 45), it("Control de cachorro", "Seguimiento de crecimiento y cuidados.", "Consultas", 50), it("Peluquería canina", "Baño y cepillado con cuidado.", "Estética", 55), it("Higiene felina", "Servicio de aseo para gatos.", "Estética", 50), it("Asesoría nutricional", "Orientación sobre alimentación de mascotas.", "Bienestar", 40)] },
  { id: "fotografia", name: "Estudio de fotografía", group: "Creativos", emoji: "📸", brand: "Luz Norte Foto", tagline: "Fotografía que cuenta tu historia", hero: "Sesiones de retrato, bodas y producto con edición profesional incluida.", cta: "Ver galería", feature: "portfolio",
    items: [it("Retratos", "Sesiones en estudio y exteriores.", "Retrato"), it("Bodas", "Cobertura completa del gran día.", "Eventos"), it("Producto", "Fotos para e-commerce y catálogos.", "Comercial"), it("Paisaje", "Series de viajes por los Andes.", "Viajes"), it("Moda", "Lookbooks para marcas locales.", "Comercial"), it("Familia", "Recuerdos naturales en casa.", "Retrato")] },
  { id: "abogados", name: "Estudio de abogados", group: "Negocios", emoji: "⚖️", brand: "Vega & Asociados", tagline: "Asesoría legal clara y cercana", hero: "Defendemos a personas y empresas con más de 20 años de experiencia.", cta: "Agendar consulta", feature: "booking",
    items: [it("Consulta inicial", "Evaluamos tu caso y te orientamos.", "30 min", 60), it("Derecho laboral", "Despidos, beneficios y contratos.", "60 min", 180), it("Derecho de familia", "Divorcios, alimentos y tenencia.", "60 min", 200), it("Empresas", "Constitución y contratos comerciales.", "60 min", 250), it("Inmobiliario", "Compraventa y saneamiento.", "45 min", 220), it("Penal", "Defensa y acompañamiento.", "60 min", 300)] },
  { id: "yoga", name: "Estudio de yoga", group: "Salud y deporte", emoji: "🧘", brand: "Prana Yoga", tagline: "Respira, muévete, encuentra calma", hero: "Clases para todos los niveles, meditación y talleres de fin de semana.", cta: "Reservar clase", feature: "schedule",
    items: [it("Hatha suave", "Lunes · 7:30 · Sala Sol", "Lunes"), it("Vinyasa flow", "Lunes · 19:00 · Sala Luna", "Lunes"), it("Yin yoga", "Martes · 20:00 · Sala Sol", "Martes"), it("Meditación", "Miércoles · 7:00 · Jardín", "Miércoles"), it("Yoga prenatal", "Jueves · 10:00 · Sala Luna", "Jueves"), it("Ashtanga", "Sábado · 9:00 · Sala Sol", "Sábado")] },
  { id: "conferencia", name: "Conferencia tech", group: "Eventos", emoji: "🎤", brand: "DevSummit Lima", tagline: "El evento de tecnología del año", hero: "2 días · 40 charlas · 1500 asistentes · Centro de Convenciones de Lima", cta: "Comprar entrada", feature: "event",
    items: [it("Registro y café", "08:30 · Hall principal", "Día 1"), it("Keynote: IA en 2027", "09:30 · Auditorio A", "Día 1"), it("Talleres prácticos", "11:00 · Salas 1 a 6", "Día 1"), it("Networking", "18:00 · Terraza", "Día 1"), it("Panel de startups", "10:00 · Auditorio A", "Día 2"), it("Hackathon y premios", "15:00 · Auditorio B", "Día 2")] },
  { id: "musica", name: "Academia de música", group: "Educación", emoji: "🎸", brand: "Ritmo Academia", tagline: "Aprende a tocar tu instrumento favorito", hero: "Clases presenciales y online para niños y adultos, desde cero.", cta: "Inscribirme", feature: "courses",
    items: [it("Guitarra acústica", "Acordes, ritmos y canciones.", "Cuerdas", 180), it("Piano desde cero", "Lectura y técnica básica.", "Teclados", 220), it("Batería", "Coordinación y grooves.", "Percusión", 200), it("Canto", "Respiración y afinación.", "Voz", 190), it("Violín", "Postura y primeras piezas.", "Cuerdas", 230), it("Producción musical", "Graba y mezcla en casa.", "Producción", 260)] },
  { id: "podcast", name: "Podcast", group: "Contenido", emoji: "🎙️", brand: "Charla Abierta", tagline: "Conversaciones que valen la pena", hero: "Cada martes un episodio nuevo sobre emprendimiento, cultura y tecnología.", cta: "Escuchar ahora", feature: "blog",
    items: [it("Ep. 42 · Emprender sin miedo", "Con una fundadora que empezó en su cocina.", "Emprendimiento"), it("Ep. 41 · La música peruana hoy", "Nuevos sonidos que viajan por el mundo.", "Cultura"), it("Ep. 40 · IA para todos", "Cómo usarla sin ser experto.", "Tecnología"), it("Ep. 39 · Finanzas personales", "Ahorrar con metas claras.", "Emprendimiento"), it("Ep. 38 · Cine independiente", "Hacer películas con poco presupuesto.", "Cultura"), it("Ep. 37 · Apps que cambian vidas", "Historias de desarrolladores locales.", "Tecnología")] },
  { id: "app-movil", name: "Landing de app móvil", group: "Negocios", emoji: "📱", brand: "Pocket", tagline: "Tus finanzas en el bolsillo", hero: "Controla gastos, ahorra con metas y recibe alertas. Descárgala gratis.", cta: "Descargar app", feature: "pricing",
    items: [it("Gratis", "Registro de gastos y 3 metas.", "plan", 0), it("Plus", "Metas ilimitadas y reportes.", "plan", 5), it("Familia", "Hasta 5 cuentas compartidas.", "plan", 12), it("Alertas inteligentes", "Avisos antes de pasarte del presupuesto.", "feature"), it("Sincronización", "Tus datos en todos tus dispositivos.", "feature"), it("Seguridad", "Cifrado y bloqueo con huella.", "feature")] },
  { id: "taller", name: "Taller mecánico", group: "Servicios", emoji: "🔧", brand: "Motor Pro", tagline: "Tu auto en manos expertas", hero: "Mantenimiento, diagnóstico computarizado y repuestos originales con garantía.", cta: "Reservar revisión", feature: "booking",
    items: [it("Cambio de aceite", "Aceite sintético y filtro.", "30 min", 120), it("Diagnóstico", "Escáner computarizado.", "45 min", 80), it("Frenos", "Pastillas y discos.", "90 min", 250), it("Alineamiento", "Alineación y balanceo.", "60 min", 90), it("Afinamiento", "Bujías, filtros e inyectores.", "120 min", 320), it("Aire acondicionado", "Carga y revisión.", "60 min", 150)] },
];

const ALL_KINDS: TemplateKind[] = [...TEMPLATE_KINDS, ...GAME_KINDS];

export const DEPOF_TEMPLATES: DepofTemplate[] = ALL_KINDS.flatMap((kind) => TEMPLATE_STYLES.map((style) => ({
  id: `${kind.id}-${style.id}`, name: `${kind.name} · ${style.name}`, group: kind.group, emoji: kind.emoji, kind, style,
  description: `${kind.brand}: ${kind.tagline}.`,
})));

export const TEMPLATE_GROUPS = ["Todas", ...Array.from(new Set(ALL_KINDS.map((k) => k.group)))];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const PHOTOS: Record<string, string[]> = {
  "tienda-ropa": ["1441986300917-64674bd600d8", "1445205170230-053b83016050", "1490481651871-ab68de25d43d", "1483985988355-763728e1935b", "1434389677669-e08b4cac3105", "1525507119028-ed4c629a60a3"],
  "tienda-tech": ["1505740420928-5e560c06d30e", "1546435770-a3e426bf472b", "1523275335684-37898b6baf30", "1518770660439-4636190af475", "1498049794561-7780e7231661", "1468495244123-6c6c332eeece"],
  "restaurante": ["1414235077428-338989a2e8c0", "1504674900247-0877df9cc836", "1517248135467-4c7edcad34c4", "1540189549336-e6e99c3679fe", "1555396273-367ea4eb4db5", "1565299624946-b28f40a0ae38"],
  "cafeteria": ["1495474472287-4d71bcdd2085", "1509042239860-f550ce710b93", "1501339847302-ac426a4a7cbb", "1442512595331-e89e73853f31", "1461023058943-07fcbe16d735", "1497935586351-b67a49e012bf"],
  "portafolio": ["1498050108023-c5249f4df085", "1561070791-2526d30994b5", "1559028012-481c04fa702d", "1626785774573-4b799315345d", "1545235617-9465d2a55698", "1581291518857-4e27b48ff24e"],
  "agencia": ["1522071820081-009f0129c71c", "1552664730-d307ca884978", "1600880292203-757bb62b4baf", "1556761175-5973dc0f32e7", "1521737604893-d14cc237f11d", "1557804506-669a67965ba0"],
  "saas": ["1460925895917-afdab827c52f", "1551288049-bebda4e38f71", "1519389950473-47ba0277781c", "1531403009284-440f080d1e12", "1553877522-43269d4ea984", "1504868584819-f8e8b4b6d7e3"],
  "gimnasio": ["1534438327276-14e5300c3a48", "1517836357463-d25dfeac3438", "1571019613454-1cb2f99b2d8b", "1540497077202-7c8a3999166f", "1583454110551-21f2fa2afe61", "1574680096145-d05b474e2155"],
  "clinica": ["1588776814546-1ffcf47267a5", "1606811971618-4486d14f3f99", "1629909613654-28e377c37b09", "1598256989800-fe5f95da9787", "1609840114035-3c981b782dfe", "1576091160550-2173dba999ef"],
  "inmobiliaria": ["1564013799919-ab600027ffc6", "1568605114967-8130f3a36994", "1512917774080-9991f1c4c750", "1600596542815-ffad4c1539a9", "1502672260266-1c1ef2d93688", "1560448204-e02f11c3d0e2"],
  "academia": ["1427504494785-3a9ca7044f45", "1503676260728-1c00da094a0b", "1513258496099-48168024aec0", "1522202176988-66273c2fd55f", "1488190211105-8b0e65b80b4e", "1434030216411-0b793f4b4173"],
  "boda": ["1519741497674-611481863552", "1511285560929-80b456fea0bc", "1465495976277-4387d4b0b4c6", "1469371670807-013ccf25f16a", "1522673607200-164d1b6ce486", "1519225421980-715cb0215aed"],
  "hotel": ["1566073771259-6a8506099945", "1582719478250-c89cae4dc85b", "1590490360182-c33d57733427", "1611892440504-42a792e24d32", "1551882547-ff40c63fe5fa", "1542314831-068cd1dbfeeb"],
  "blog": ["1488646953014-85cb44e25828", "1469854523086-cc02fe5d8800", "1507525428034-b723cf961d3e", "1476514525535-07fb3b4ae5f1", "1501785888041-af3ef285b470", "1499678329028-101435549a4e"],
  "barberia": ["1503951914875-452162b0f3f1", "1585747860715-2ba37e788b70", "1621605815971-fbc98d665033", "1599351431202-1e0f0137899a", "1622286342621-4bd786c2447c", "1512690459411-b9245aed614b"],
  "libreria": ["1507842217343-583bb7270b66", "1512820790803-83ca734da794", "1544947950-fa07a98d237f", "1495446815901-a7297e633e8d", "1519682337058-a94d519337bc", "1456513080510-7bf3a84b82f8"],
  "veterinaria": ["1628009368231-7bb7cbcb1e5", "1601758228041-f3b2795255f1", "1516734212186-a967f81ad0d7", "1583337130417-3346a1be7dee", "1548199973-03cce0bbc87b", "1552053831-71594a27632d"],
  "fotografia": ["1452587925148-ce544e77e70d", "1516035069371-29a1b244cc32", "1502920917128-1aa500764cbd", "1495745966610-2a67f2297e5e", "1493863641943-9b68992a8d07", "1471341971476-ae15ff5dd4ea"],
  "abogados": ["1589829545856-d10d557cf95f", "1505664194779-8beaceb93744", "1450101499163-c8848c66ca85", "1521791055366-0d553872125f", "1436450412740-6b988f486c6b", "1479142506502-19b3a3b7ff33"],
  "yoga": ["1544367567-0f2fcb009e0b", "1506126613408-eca07ce68773", "1575052814086-f385e2e2ad1b", "1599901860904-17e6ed7083a0", "1545205597-3d9d02c29597", "1588286840104-8957b019727f"],
  "conferencia": ["1540575467063-178a50c2df87", "1505373877841-8d25f7d46678", "1475721027785-f74eccf877e2", "1511578314322-379afb476865", "1492684223066-81342ee5ff30", "1559223607-a43c990c692c"],
  "musica": ["1511379938547-c1f69419868d", "1520523839897-bd0b52f945a0", "1507838153414-b4b713384a76", "1514320291840-2e0a9bf2a9ae", "1465847899084-d164df4dedc6", "1460036521480-ff49c08c2781"],
  "podcast": ["1478737270239-2f02b77fc618", "1590602847861-f357a9332bbc", "1589903308904-1010c2294adc", "1581368135153-a506cf13b1e1", "1559523161-0fc0d8b38a7a", "1524678606370-a47ad25cb82a"],
  "app-movil": ["1512941937669-90a1b58e7e9c", "1551650975-87deedd944c3", "1555774698-0b77e0d5fac6", "1526498460520-4c246339dccb", "1563986768609-322da13575f3", "1607252650355-f7fd0460ccdb"],
  "taller": ["1486262715619-67b85e0b08d3", "1487754180451-c456f719a1fc", "1625047509248-ec889cbff17f", "1619642751034-765dfdf7c58e", "1503376780353-7e6692767b70", "1492144534655-ae79c964c9d7"],
};
// Fotos reales de Unsplash elegidas para cada tipo de web. n = número de foto (0 = portada).
const img = (kindId: string, n: number, w = 800, h = 560) => {
  const list = PHOTOS[kindId] ?? PHOTOS["blog"]!;
  return `https://images.unsplash.com/photo-${list[n % list.length]}?auto=format&fit=crop&w=${w}&h=${h}&q=75`;
};
/** Foto pequeña de portada para el selector de plantillas. */
export const templateThumb = (kindId: string) => {
  const g = GAME_KINDS.find((k) => k.id === kindId);
  if (!g) return img(kindId, 0, 240, 180);
  const hue = (kindId.length * 47 + kindId.charCodeAt(6) * 13) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},85%,55%)"/><stop offset="1" stop-color="hsl(${(hue + 70) % 360},80%,25%)"/></linearGradient></defs><rect width="240" height="180" fill="url(#g)"/><circle cx="200" cy="30" r="50" fill="#ffffff22"/><circle cx="30" cy="160" r="60" fill="#00000022"/><text x="120" y="108" font-size="72" text-anchor="middle">${g.emoji}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};
const money = (n: number) => `S/ ${n.toLocaleString("es-PE")}`;

function featureSection(k: TemplateKind): string {
  const tags = Array.from(new Set(k.items.map((i) => i.tag)));
  const filters = `<div class="chips" data-filters>${["Todos", ...tags].map((t, i) => `<button class="chip${i === 0 ? " active" : ""}" data-filter="${esc(t)}">${esc(t)}</button>`).join("")}</div>`;
  switch (k.feature) {
    case "game": return "";
    case "shop":
      return `<section id="productos" class="section"><div class="container"><h2 class="reveal">Productos destacados</h2>${filters}
<div class="grid">${k.items.map((i, n) => `<article class="card reveal" data-tag="${esc(i.tag)}"><img src="${img(k.id, n + 1)}" alt="${esc(i.title)}" loading="lazy"><div class="card-body"><span class="pill">${esc(i.tag)}</span><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p><div class="row"><strong>${money(i.price ?? 0)}</strong><button class="btn small" data-add="${esc(i.title)}" data-price="${i.price ?? 0}">Agregar</button></div></div></article>`).join("")}</div></div></section>
<button class="cart-fab" data-cart-open aria-label="Abrir carrito">🛒 <span data-cart-count>0</span></button>
<aside class="drawer" data-cart><div class="drawer-head"><h3>Tu carrito</h3><button class="icon" data-cart-close aria-label="Cerrar">✕</button></div><ul data-cart-items></ul><div class="drawer-foot"><div class="row"><span>Total</span><strong data-cart-total>S/ 0</strong></div><button class="btn full" data-checkout>Finalizar pedido</button></div></aside>`;
    case "menu":
      return `<section id="carta" class="section"><div class="container"><h2 class="reveal">Nuestra carta</h2>${filters}
<div class="menu">${k.items.map((i) => `<div class="menu-item reveal" data-tag="${esc(i.tag)}"><div><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p></div><strong>${money(i.price ?? 0)}</strong></div>`).join("")}</div></div></section>
<section id="reservas" class="section alt"><div class="container narrow"><h2 class="reveal">Reserva tu mesa</h2><form class="form reveal" data-form="reserva"><div class="two"><label>Nombre<input name="nombre" required></label><label>Teléfono<input name="telefono" type="tel" required pattern="[0-9 +]{7,}"></label></div><div class="three"><label>Fecha<input name="fecha" type="date" required></label><label>Hora<input name="hora" type="time" required></label><label>Personas<input name="personas" type="number" min="1" max="20" value="2" required></label></div><button class="btn full">Confirmar reserva</button><p class="ok" hidden>✅ ¡Reserva recibida! Te escribiremos para confirmar.</p></form></div></section>`;
    case "portfolio":
      return `<section id="proyectos" class="section"><div class="container"><h2 class="reveal">Proyectos</h2>${filters}
<div class="grid">${k.items.map((i, n) => `<article class="card project reveal" data-tag="${esc(i.tag)}" data-modal="${esc(i.title)}" data-text="${esc(i.text)}" data-img="${img(k.id, n + 1, 1200, 800)}"><img src="${img(k.id, n + 1)}" alt="${esc(i.title)}" loading="lazy"><div class="card-body"><span class="pill">${esc(i.tag)}</span><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p></div></article>`).join("")}</div></div></section>
<div class="modal" data-modal-box hidden><div class="modal-card"><button class="icon close" data-modal-close aria-label="Cerrar">✕</button><img alt=""><h3></h3><p></p></div></div>`;
    case "pricing": {
      const plans = k.items.filter((i) => i.tag === "plan"); const feats = k.items.filter((i) => i.tag !== "plan");
      return `<section id="funciones" class="section"><div class="container"><h2 class="reveal">Todo lo que necesitas</h2><div class="grid">${feats.map((f) => `<div class="card pad reveal"><div class="emoji">✦</div><h3>${esc(f.title)}</h3><p>${esc(f.text)}</p></div>`).join("")}</div></div></section>
<section id="precios" class="section alt"><div class="container"><h2 class="reveal">Precios simples</h2><div class="toggle reveal"><span>Mensual</span><label class="switch"><input type="checkbox" data-annual><span></span></label><span>Anual <em>-20%</em></span></div>
<div class="grid">${plans.map((p, n) => `<div class="card pad price reveal${n === 1 ? " featured" : ""}"><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p><div class="amount" data-monthly="${p.price}">${p.price ? `$${p.price}<small>/mes</small>` : "Gratis"}</div><button class="btn full">${p.price ? "Elegir plan" : "Empezar"}</button></div>`).join("")}</div></div></section>
<section id="faq" class="section"><div class="container narrow"><h2 class="reveal">Preguntas frecuentes</h2>${[["¿Puedo cancelar cuando quiera?", "Sí, sin permanencia ni costos ocultos."], ["¿Hay prueba gratis?", "14 días con todas las funciones Pro."], ["¿Mis datos están seguros?", "Cifrado de extremo a extremo y copias diarias."]].map(([q, a]) => `<details class="faq reveal"><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></section>`;
    }
    case "schedule":
      return `<section id="horarios" class="section"><div class="container"><h2 class="reveal">Horario de clases</h2>${filters}<div class="grid">${k.items.map((i) => `<div class="card pad reveal" data-tag="${esc(i.tag)}"><span class="pill">${esc(i.tag)}</span><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p></div>`).join("")}</div></div></section>
<section id="imc" class="section alt"><div class="container narrow"><h2 class="reveal">Calcula tu IMC</h2><form class="form reveal" data-bmi><div class="two"><label>Peso (kg)<input name="peso" type="number" step="0.1" min="20" required></label><label>Altura (cm)<input name="altura" type="number" min="100" required></label></div><button class="btn full">Calcular</button><p class="result" data-bmi-result></p></form></div></section>
<section id="planes" class="section"><div class="container"><h2 class="reveal">Membresías</h2><div class="grid">${[["Mensual", 120], ["Trimestral", 320], ["Anual", 1100]].map(([n, p]) => `<div class="card pad price reveal"><h3>${n}</h3><div class="amount">${money(p as number)}</div><button class="btn full" data-scroll="#contacto">Inscribirme</button></div>`).join("")}</div></div></section>`;
    case "booking":
      return `<section id="servicios" class="section"><div class="container"><h2 class="reveal">Servicios</h2><div class="grid">${k.items.map((i) => `<div class="card pad reveal"><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p><div class="row"><span class="pill">${esc(i.tag)}</span><strong>${money(i.price ?? 0)}</strong></div></div>`).join("")}</div></div></section>
<section id="cita" class="section alt"><div class="container narrow"><h2 class="reveal">Reserva tu cita</h2><form class="form reveal" data-form="cita"><div class="two"><label>Nombre<input name="nombre" required></label><label>Teléfono<input name="telefono" type="tel" required></label></div><label>Servicio<select name="servicio" required>${k.items.map((i) => `<option>${esc(i.title)}</option>`).join("")}</select></label><label>Fecha<input name="fecha" type="date" required data-date></label><div class="slots" data-slots>${["09:00", "10:00", "11:00", "12:00", "15:00", "16:00", "17:00", "18:00"].map((h) => `<button type="button" class="chip" data-slot="${h}">${h}</button>`).join("")}</div><input type="hidden" name="hora" required><button class="btn full">Confirmar cita</button><p class="ok" hidden>✅ ¡Cita reservada! Te enviaremos un recordatorio.</p></form></div></section>`;
    case "listings":
      return `<section id="propiedades" class="section"><div class="container"><h2 class="reveal">Propiedades</h2><div class="filters reveal"><label>Dormitorios<select data-rooms><option value="0">Todos</option><option value="1">1+</option><option value="2">2+</option><option value="3">3+</option><option value="4">4+</option></select></label><label>Precio máx.<input type="range" min="200000" max="1300000" step="50000" value="1300000" data-max><output data-max-out>S/ 1,300,000</output></label></div>
<div class="grid">${k.items.map((i, n) => `<article class="card reveal" data-rooms-n="${esc(i.tag)}" data-price="${i.price}"><img src="${img(k.id, n + 1)}" alt="${esc(i.title)}" loading="lazy"><div class="card-body"><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p><strong>${money(i.price ?? 0)}</strong></div></article>`).join("")}</div><p class="empty" data-empty hidden>No hay propiedades con esos filtros.</p></div></section>
<section id="credito" class="section alt"><div class="container narrow"><h2 class="reveal">Simula tu crédito</h2><form class="form reveal" data-loan><div class="three"><label>Monto (S/)<input name="monto" type="number" value="400000" min="10000" required></label><label>Tasa anual %<input name="tasa" type="number" value="8.5" step="0.1" required></label><label>Años<input name="anios" type="number" value="20" min="1" max="30" required></label></div><button class="btn full">Calcular cuota</button><p class="result" data-loan-result></p></form></div></section>`;
    case "courses":
      return `<section id="cursos" class="section"><div class="container"><h2 class="reveal">Cursos</h2><input class="search reveal" placeholder="Buscar curso…" data-search>${filters}<div class="grid">${k.items.map((i, n) => `<article class="card reveal" data-tag="${esc(i.tag)}" data-title="${esc(i.title.toLowerCase())}"><img src="${img(k.id, n + 1)}" alt="${esc(i.title)}" loading="lazy"><div class="card-body"><span class="pill">${esc(i.tag)}</span><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p><div class="row"><strong>${money(i.price ?? 0)}</strong><button class="btn small" data-enroll="${esc(i.title)}">Inscribirme</button></div></div></article>`).join("")}</div></div></section>`;
    case "event":
      return `<section id="cuenta" class="section alt"><div class="container"><h2 class="reveal">Faltan</h2><div class="countdown reveal" data-countdown="${new Date(Date.now() + 1000 * 60 * 60 * 24 * 90).toISOString().slice(0, 10)}T16:00:00"><div><b data-d>0</b><span>días</span></div><div><b data-h>0</b><span>horas</span></div><div><b data-m>0</b><span>min</span></div><div><b data-s>0</b><span>seg</span></div></div></div></section>
<section id="programa" class="section"><div class="container"><h2 class="reveal">Programa</h2><div class="timeline">${k.items.map((i) => `<div class="card pad reveal"><span class="pill">${esc(i.tag)}</span><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p></div>`).join("")}</div></div></section>
<section id="rsvp" class="section alt"><div class="container narrow"><h2 class="reveal">Confirma tu asistencia</h2><form class="form reveal" data-form="rsvp"><label>Nombre completo<input name="nombre" required></label><div class="two"><label>¿Asistirás?<select name="asiste"><option>Sí, ahí estaré</option><option>No podré ir</option></select></label><label>Acompañantes<input name="acompanantes" type="number" min="0" max="5" value="0"></label></div><label>Mensaje para los novios<textarea name="mensaje" rows="3"></textarea></label><button class="btn full">Enviar</button><p class="ok" hidden>💌 ¡Gracias! Guardamos tu respuesta.</p></form></div></section>`;
    case "rooms":
      return `<section id="habitaciones" class="section"><div class="container"><h2 class="reveal">Habitaciones</h2>${filters}<div class="grid">${k.items.map((i, n) => `<article class="card reveal" data-tag="${esc(i.tag)}"><img src="${img(k.id, n + 1)}" alt="${esc(i.title)}" loading="lazy"><div class="card-body"><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p><div class="row"><strong>${money(i.price ?? 0)}<small>/noche</small></strong><button class="btn small" data-room="${esc(i.title)}" data-price="${i.price}">Elegir</button></div></div></article>`).join("")}</div></div></section>
<section id="reservar" class="section alt"><div class="container narrow"><h2 class="reveal">Tu reserva</h2><form class="form reveal" data-stay><label>Habitación<select name="hab" data-room-select>${k.items.map((i) => `<option value="${i.price}">${esc(i.title)}</option>`).join("")}</select></label><div class="three"><label>Llegada<input name="in" type="date" required></label><label>Salida<input name="out" type="date" required></label><label>Huéspedes<input type="number" min="1" max="6" value="2"></label></div><p class="result" data-stay-result>Elige tus fechas para ver el total.</p><button class="btn full">Reservar ahora</button><p class="ok" hidden>✅ ¡Reserva confirmada! Revisa tu correo.</p></form></div></section>`;
    case "blog":
      return `<section id="articulos" class="section"><div class="container"><h2 class="reveal">Últimos artículos</h2><input class="search reveal" placeholder="Buscar artículos…" data-search>${filters}<div class="grid">${k.items.map((i, n) => `<article class="card project reveal" data-tag="${esc(i.tag)}" data-title="${esc(i.title.toLowerCase())}" data-modal="${esc(i.title)}" data-text="${esc(i.text)} Lorem ipsum dolor sit amet, consectetur adipiscing elit. Integer nec odio. Praesent libero. Sed cursus ante dapibus diam." data-img="${img(k.id, n + 1, 1200, 700)}"><img src="${img(k.id, n + 1)}" alt="${esc(i.title)}" loading="lazy"><div class="card-body"><span class="pill">${esc(i.tag)}</span><h3>${esc(i.title)}</h3><p>${esc(i.text)}</p><small class="muted">${3 + n} min de lectura</small></div></article>`).join("")}</div></div></section>
<div class="modal" data-modal-box hidden><div class="modal-card"><button class="icon close" data-modal-close aria-label="Cerrar">✕</button><img alt=""><h3></h3><p></p></div></div>
<section id="newsletter" class="section alt"><div class="container narrow"><h2 class="reveal">Suscríbete</h2><form class="form inline reveal" data-form="newsletter"><input name="email" type="email" placeholder="tu@correo.com" required><button class="btn">Suscribirme</button><p class="ok" hidden>📬 ¡Listo! Revisa tu bandeja.</p></form></div></section>`;
  }
}

export function buildTemplate(t: DepofTemplate): TemplateFiles {
  if (t.kind.feature === "game") return buildGame(t);
  const { kind: k, style: s } = t;
  const navLinks = { shop: ["productos", "contacto"], menu: ["carta", "reservas", "contacto"], portfolio: ["proyectos", "contacto"], pricing: ["funciones", "precios", "faq"], schedule: ["horarios", "imc", "planes", "contacto"], booking: ["servicios", "cita", "contacto"], listings: ["propiedades", "credito", "contacto"], courses: ["cursos", "contacto"], event: ["cuenta", "programa", "rsvp"], rooms: ["habitaciones", "reservar", "contacto"], blog: ["articulos", "newsletter"], game: [] as string[] }[k.feature];
  const label = (id: string) => ({ productos: "Productos", contacto: "Contacto", carta: "Carta", reservas: "Reservas", proyectos: "Proyectos", funciones: "Funciones", precios: "Precios", faq: "FAQ", horarios: "Horarios", imc: "IMC", planes: "Planes", servicios: "Servicios", cita: "Citas", propiedades: "Propiedades", credito: "Crédito", cursos: "Cursos", cuenta: "Cuenta regresiva", programa: "Programa", rsvp: "Confirmar", habitaciones: "Habitaciones", reservar: "Reservar", articulos: "Artículos", newsletter: "Newsletter" } as Record<string, string>)[id] ?? id;
  const first = navLinks[0];
  const contact = navLinks.includes("contacto") ? `<section id="contacto" class="section alt"><div class="container narrow"><h2 class="reveal">Contáctanos</h2><form class="form reveal" data-form="contacto"><div class="two"><label>Nombre<input name="nombre" required></label><label>Correo<input name="email" type="email" required></label></div><label>Mensaje<textarea name="mensaje" rows="4" required></textarea></label><button class="btn full">Enviar mensaje</button><p class="ok" hidden>✅ ¡Mensaje enviado! Te responderemos pronto.</p></form></div></section>` : "";
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(k.brand)} · ${esc(k.tagline)}</title>
<meta name="description" content="${esc(k.hero)}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&family=Space+Grotesk:wght@600;700&family=Poppins:wght@400;600;800&family=Nunito:wght@400;700;900&family=Montserrat:wght@600;800&family=Playfair+Display:wght@600;800&family=Lato:wght@400;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="style.css">
</head>
<body>
<header class="nav"><div class="container nav-in"><a href="#" class="logo">${k.emoji} ${esc(k.brand)}</a><button class="icon burger" data-burger aria-label="Menú">☰</button><nav data-menu>${navLinks.map((l) => `<a href="#${l}">${label(l)}</a>`).join("")}</nav></div></header>
<main>
<section class="hero"><div class="container hero-in"><div class="reveal"><span class="pill">${esc(t.group)}</span><h1>${esc(k.tagline)}</h1><p>${esc(k.hero)}</p><div class="row start"><a class="btn" href="#${first}">${esc(k.cta)}</a><a class="btn ghost" href="#${navLinks[navLinks.length - 1]}">Saber más</a></div></div><img class="hero-img reveal" src="${img(k.id, 0, 900, 700)}" alt="${esc(k.brand)}"></div></section>
${featureSection(k)}
<section class="section"><div class="container"><h2 class="reveal">Lo que dicen nuestros clientes</h2><div class="grid">${[["María G.", "Excelente atención, superó mis expectativas."], ["Carlos R.", "Rápidos, profesionales y muy amables."], ["Sofía L.", "Lo recomiendo al 100%. Volveré pronto."]].map(([n, q]) => `<blockquote class="card pad reveal"><p>“${q}”</p><footer>★★★★★ · ${n}</footer></blockquote>`).join("")}</div></div></section>
${contact}
</main>
<footer class="foot"><div class="container row"><span>© <span data-year></span> ${esc(k.brand)}</span><span class="muted">Hecho con Depof</span></div></footer>
<div class="toast" data-toast></div>
<script src="script.js"></script>
</body>
</html>
`;
  const css = `:root{--bg:${s.bg};--surface:${s.surface};--text:${s.text};--muted:${s.muted};--primary:${s.primary};--accent:${s.accent};--radius:${s.radius};--font:${s.font};--heading:${s.heading}}
*{box-sizing:border-box;margin:0}html{scroll-behavior:smooth}body{font-family:var(--font);background:var(--bg);color:var(--text);line-height:1.6}
img{max-width:100%;display:block}a{color:inherit;text-decoration:none}h1,h2,h3{font-family:var(--heading);line-height:1.15}
.container{width:min(1120px,92%);margin:auto}.narrow{width:min(720px,92%)}.section{padding:80px 0}.alt{background:var(--surface)}
h2{font-size:clamp(1.8rem,4vw,2.6rem);margin-bottom:28px;text-align:center}.muted{color:var(--muted)}
.nav{position:sticky;top:0;z-index:50;backdrop-filter:blur(12px);background:color-mix(in srgb,var(--bg) 82%,transparent);border-bottom:1px solid color-mix(in srgb,var(--text) 10%,transparent)}
.nav-in{display:flex;align-items:center;justify-content:space-between;height:68px}.logo{font-family:var(--heading);font-weight:800;font-size:1.25rem}
.nav nav{display:flex;gap:26px}.nav nav a{color:var(--muted);font-weight:600;transition:color .2s}.nav nav a:hover{color:var(--primary)}
.icon{background:none;border:0;color:var(--text);font-size:1.3rem;cursor:pointer}.burger{display:none}
.hero{padding:90px 0 70px;background:radial-gradient(1000px 500px at 80% -10%,color-mix(in srgb,var(--primary) 22%,transparent),transparent)}
.hero-in{display:grid;grid-template-columns:1.1fr 1fr;gap:48px;align-items:center}.hero h1{font-size:clamp(2.3rem,5.5vw,4rem);margin:16px 0}.hero p{color:var(--muted);font-size:1.15rem;margin-bottom:28px}
.hero-img{border-radius:calc(var(--radius) * 1.5);box-shadow:0 30px 60px -20px color-mix(in srgb,var(--primary) 45%,transparent);aspect-ratio:9/7;object-fit:cover}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--primary);color:${s.id === "lujo" ? "#111" : "#fff"};border:0;border-radius:var(--radius);padding:13px 24px;font-weight:700;font:inherit;font-weight:700;cursor:pointer;transition:transform .2s,box-shadow .2s}
.btn:hover{transform:translateY(-2px);box-shadow:0 12px 24px -10px var(--primary)}.btn.ghost{background:transparent;color:var(--text);border:1.5px solid color-mix(in srgb,var(--text) 25%,transparent)}
.btn.small{padding:8px 14px;font-size:.9rem}.btn.full{width:100%}
.row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.row.start{justify-content:flex-start}
.pill{display:inline-block;font-size:.78rem;font-weight:700;padding:4px 12px;border-radius:999px;background:color-mix(in srgb,var(--primary) 15%,transparent);color:var(--primary)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:24px}
.card{background:var(--surface);border-radius:var(--radius);overflow:hidden;border:1px solid color-mix(in srgb,var(--text) 8%,transparent);transition:transform .25s,box-shadow .25s}
.alt .card{background:var(--bg)}.card:hover{transform:translateY(-4px);box-shadow:0 20px 40px -24px color-mix(in srgb,var(--text) 50%,transparent)}
.card img{aspect-ratio:4/3;object-fit:cover;width:100%}.card-body,.pad{padding:22px}.card h3{margin:10px 0 6px}.card p{color:var(--muted);margin-bottom:14px}
.project{cursor:pointer}.emoji{font-size:1.6rem;color:var(--primary)}
.chips{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-bottom:28px}
.chip{border:1.5px solid color-mix(in srgb,var(--text) 18%,transparent);background:transparent;color:var(--text);padding:8px 16px;border-radius:999px;font:inherit;font-weight:600;cursor:pointer;transition:all .2s}
.chip.active,.chip:hover{background:var(--primary);border-color:var(--primary);color:${s.id === "lujo" ? "#111" : "#fff"}}
.hide{display:none!important}
.menu{display:grid;gap:14px}.menu-item{display:flex;justify-content:space-between;gap:20px;padding:20px 24px;background:var(--surface);border-radius:var(--radius)}.menu-item p{color:var(--muted)}.menu-item strong{color:var(--primary);white-space:nowrap}
.form{display:grid;gap:16px}.form label{display:grid;gap:6px;font-weight:600;font-size:.92rem}
.form input,.form select,.form textarea,.search{width:100%;padding:12px 14px;border-radius:calc(var(--radius) * .7);border:1.5px solid color-mix(in srgb,var(--text) 15%,transparent);background:var(--bg);color:var(--text);font:inherit}
.alt .form input,.alt .form select,.alt .form textarea{background:var(--surface)}
.form input:focus,.form select:focus,.form textarea:focus,.search:focus{outline:2px solid var(--primary);outline-offset:1px}
.form.inline{grid-template-columns:1fr auto}.search{margin:0 auto 20px;display:block;max-width:420px}
.two{display:grid;grid-template-columns:1fr 1fr;gap:16px}.three{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.ok{color:#16a34a;font-weight:700;text-align:center}.result{font-weight:700;text-align:center;font-size:1.1rem}
.slots{display:flex;flex-wrap:wrap;gap:8px}.slots .chip{padding:6px 12px}
.toggle{display:flex;align-items:center;justify-content:center;gap:12px;margin-bottom:28px;font-weight:600}.toggle em{color:var(--accent);font-style:normal}
.switch{position:relative;width:52px;height:28px}.switch input{opacity:0;width:0;height:0}.switch span{position:absolute;inset:0;background:color-mix(in srgb,var(--text) 20%,transparent);border-radius:99px;cursor:pointer;transition:.3s}
.switch span::before{content:"";position:absolute;width:22px;height:22px;left:3px;top:3px;background:#fff;border-radius:50%;transition:.3s}.switch input:checked+span{background:var(--primary)}.switch input:checked+span::before{transform:translateX(24px)}
.price .amount{font-size:2.4rem;font-weight:800;font-family:var(--heading);margin:10px 0 18px}.price small{font-size:1rem;color:var(--muted)}
.featured{border:2px solid var(--primary);transform:scale(1.03)}
.faq{background:var(--surface);border-radius:var(--radius);padding:18px 22px;margin-bottom:12px;cursor:pointer}.faq summary{font-weight:700}.faq p{color:var(--muted);margin-top:10px}
.filters{display:flex;flex-wrap:wrap;gap:20px;justify-content:center;margin-bottom:28px}.filters label{display:flex;align-items:center;gap:10px;font-weight:600}
.filters select{padding:8px 12px;border-radius:8px;background:var(--surface);color:var(--text);border:1px solid color-mix(in srgb,var(--text) 15%,transparent)}.empty{text-align:center;color:var(--muted);margin-top:20px}
.countdown{display:flex;justify-content:center;gap:16px;flex-wrap:wrap}.countdown div{background:var(--bg);border-radius:var(--radius);padding:20px 26px;text-align:center;min-width:110px}.countdown b{display:block;font-size:2.6rem;font-family:var(--heading);color:var(--primary)}
.timeline{display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
blockquote footer{margin-top:10px;color:var(--primary);font-weight:700}
.cart-fab{position:fixed;right:22px;bottom:22px;z-index:60;background:var(--primary);color:#fff;border:0;border-radius:999px;padding:14px 20px;font:inherit;font-weight:800;cursor:pointer;box-shadow:0 12px 30px -10px var(--primary)}
.drawer{position:fixed;top:0;right:0;height:100%;width:min(380px,100%);background:var(--surface);z-index:70;transform:translateX(105%);transition:transform .35s cubic-bezier(.2,.8,.2,1);display:flex;flex-direction:column;box-shadow:-20px 0 60px -20px #0006}
.drawer.open{transform:none}.drawer-head,.drawer-foot{padding:20px;display:flex;justify-content:space-between;align-items:center}.drawer-foot{flex-direction:column;align-items:stretch;gap:14px;margin-top:auto;border-top:1px solid color-mix(in srgb,var(--text) 10%,transparent)}
.drawer ul{list-style:none;padding:0 20px;overflow:auto;display:grid;gap:12px}.drawer li{display:flex;justify-content:space-between;align-items:center;gap:10px}.drawer li button{background:none;border:1px solid color-mix(in srgb,var(--text) 20%,transparent);color:var(--text);border-radius:8px;width:28px;height:28px;cursor:pointer}
.modal{position:fixed;inset:0;background:#000a;z-index:80;display:grid;place-items:center;padding:20px;animation:fade .25s}.modal[hidden]{display:none}
.modal-card{background:var(--surface);border-radius:var(--radius);max-width:720px;width:100%;overflow:hidden;position:relative;animation:pop .3s}.modal-card img{aspect-ratio:16/9;object-fit:cover;width:100%}.modal-card h3,.modal-card p{padding:0 24px}.modal-card h3{padding-top:20px}.modal-card p{padding-bottom:24px;color:var(--muted)}
.close{position:absolute;top:10px;right:12px;background:#0008;color:#fff;border-radius:50%;width:36px;height:36px}
.toast:empty{display:none}.toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,200%);background:var(--text);color:var(--bg);padding:12px 22px;border-radius:999px;font-weight:700;z-index:90;transition:transform .35s}.toast.show{transform:translate(-50%,0)}
.foot{padding:30px 0;border-top:1px solid color-mix(in srgb,var(--text) 10%,transparent)}
.reveal{opacity:0;transform:translateY(24px);transition:opacity .7s,transform .7s}.reveal.in{opacity:1;transform:none}
@keyframes fade{from{opacity:0}}@keyframes pop{from{transform:scale(.94);opacity:0}}
@media (max-width:820px){.hero-in{grid-template-columns:1fr}.burger{display:block}.nav nav{position:absolute;top:68px;left:0;right:0;flex-direction:column;gap:0;background:var(--bg);max-height:0;overflow:hidden;transition:max-height .3s}.nav nav.open{max-height:400px}.nav nav a{padding:14px 4%}.two,.three,.form.inline{grid-template-columns:1fr}.featured{transform:none}}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}.reveal{opacity:1;transform:none}}
`;
  const js = `// ${k.brand} · funciones de la plantilla
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const money = (n) => "S/ " + Number(n).toLocaleString("es-PE");
const toast = (msg) => { const t = $("[data-toast]"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2200); };
$$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
$$("img").forEach((im, i) => im.addEventListener("error", () => { if (!im.dataset.fb) { im.dataset.fb = "1"; im.src = "https://picsum.photos/seed/depof" + i + "/800/560"; } }));

// Menú móvil
const menu = $("[data-menu]");
$("[data-burger]")?.addEventListener("click", () => menu.classList.toggle("open"));
$$("[data-menu] a").forEach((a) => a.addEventListener("click", () => menu.classList.remove("open")));
$$("[data-scroll]").forEach((b) => b.addEventListener("click", () => $(b.dataset.scroll)?.scrollIntoView({ behavior: "smooth" })));

// Animación al hacer scroll
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
$$(".reveal").forEach((el) => io.observe(el));

// Filtros por categoría y búsqueda
let activeTag = "Todos";
const applyFilters = () => {
  const q = ($("[data-search]")?.value || "").trim().toLowerCase();
  $$("[data-tag]").forEach((el) => {
    const okTag = activeTag === "Todos" || el.dataset.tag === activeTag;
    const okQ = !q || (el.dataset.title || el.textContent.toLowerCase()).includes(q);
    el.classList.toggle("hide", !(okTag && okQ));
  });
};
$$("[data-filter]").forEach((b) => b.addEventListener("click", () => { $$("[data-filter]").forEach((x) => x.classList.remove("active")); b.classList.add("active"); activeTag = b.dataset.filter; applyFilters(); }));
$("[data-search]")?.addEventListener("input", applyFilters);

// Formularios: validación y guardado local
$$("form[data-form]").forEach((f) => f.addEventListener("submit", (e) => {
  e.preventDefault();
  if (f.querySelector('input[name="hora"][type="hidden"]') && !f.hora.value) { toast("Elige un horario"); return; }
  const data = Object.fromEntries(new FormData(f));
  const key = "depof-" + f.dataset.form;
  const saved = JSON.parse(localStorage.getItem(key) || "[]"); saved.push({ ...data, at: new Date().toISOString() });
  localStorage.setItem(key, JSON.stringify(saved));
  f.reset(); $$(".chip.active", f).forEach((c) => c.classList.remove("active"));
  const ok = $(".ok", f); if (ok) { ok.hidden = false; setTimeout(() => (ok.hidden = true), 5000); }
  toast("¡Enviado!");
}));

// Horarios de citas
$$("[data-slot]").forEach((b) => b.addEventListener("click", () => { const f = b.closest("form"); $$("[data-slot]", f).forEach((x) => x.classList.remove("active")); b.classList.add("active"); f.hora.value = b.dataset.slot; }));
$$('input[type="date"]').forEach((d) => (d.min = new Date().toISOString().slice(0, 10)));

// Carrito de compras
const cartKey = "depof-cart";
let cart = JSON.parse(localStorage.getItem(cartKey) || "{}");
const drawer = $("[data-cart]");
const renderCart = () => {
  if (!drawer) return;
  const items = Object.entries(cart);
  $("[data-cart-items]").innerHTML = items.length ? items.map(([n, v]) => '<li><span>' + n + '<br><small class="muted">' + money(v.price) + ' × ' + v.qty + '</small></span><span><button data-dec="' + n + '">−</button> <button data-inc="' + n + '">+</button></span></li>').join("") : '<li class="muted">Tu carrito está vacío</li>';
  $("[data-cart-count]").textContent = items.reduce((a, [, v]) => a + v.qty, 0);
  $("[data-cart-total]").textContent = money(items.reduce((a, [, v]) => a + v.qty * v.price, 0));
  localStorage.setItem(cartKey, JSON.stringify(cart));
};
$$("[data-add]").forEach((b) => b.addEventListener("click", () => { const n = b.dataset.add; cart[n] = { price: +b.dataset.price, qty: (cart[n]?.qty || 0) + 1 }; renderCart(); toast("Agregado: " + n); }));
drawer?.addEventListener("click", (e) => { const t = e.target; const n = t.dataset?.inc || t.dataset?.dec; if (!n) return; cart[n].qty += t.dataset.inc ? 1 : -1; if (cart[n].qty <= 0) delete cart[n]; renderCart(); });
$("[data-cart-open]")?.addEventListener("click", () => drawer.classList.add("open"));
$("[data-cart-close]")?.addEventListener("click", () => drawer.classList.remove("open"));
$("[data-checkout]")?.addEventListener("click", () => {
  const items = Object.entries(cart); if (!items.length) { toast("Agrega productos primero"); return; }
  const text = "Hola, quiero pedir:%0A" + items.map(([n, v]) => "• " + n + " x" + v.qty).join("%0A") + "%0ATotal: " + $("[data-cart-total]").textContent;
  window.open("https://wa.me/?text=" + text, "_blank"); cart = {}; renderCart(); drawer.classList.remove("open");
});
renderCart();

// Ventana de detalle (proyectos y artículos)
const modal = $("[data-modal-box]");
$$("[data-modal]").forEach((c) => c.addEventListener("click", () => { $("img", modal).src = c.dataset.img; $("h3", modal).textContent = c.dataset.modal; $("p", modal).textContent = c.dataset.text; modal.hidden = false; }));
modal?.addEventListener("click", (e) => { if (e.target === modal || e.target.closest("[data-modal-close]")) modal.hidden = true; });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && modal) modal.hidden = true; });

// Precios mensual / anual
$("[data-annual]")?.addEventListener("change", (e) => $$("[data-monthly]").forEach((el) => { const p = +el.dataset.monthly; if (!p) return; el.innerHTML = e.target.checked ? "$" + Math.round(p * 12 * 0.8) + "<small>/año</small>" : "$" + p + "<small>/mes</small>"; }));

// Calculadora IMC
$("[data-bmi]")?.addEventListener("submit", (e) => { e.preventDefault(); const f = e.target; const imc = f.peso.value / (f.altura.value / 100) ** 2; const tipo = imc < 18.5 ? "Bajo peso" : imc < 25 ? "Saludable" : imc < 30 ? "Sobrepeso" : "Obesidad"; $("[data-bmi-result]").textContent = "Tu IMC es " + imc.toFixed(1) + " · " + tipo; });

// Filtros de propiedades y simulador de crédito
const rooms = $("[data-rooms]"), maxP = $("[data-max]");
const filterHomes = () => { let shown = 0; $$("[data-rooms-n]").forEach((c) => { const ok = +c.dataset.roomsN >= +rooms.value && +c.dataset.price <= +maxP.value; c.classList.toggle("hide", !ok); if (ok) shown++; }); $("[data-max-out]").textContent = money(maxP.value); $("[data-empty]").hidden = shown > 0; };
rooms?.addEventListener("change", filterHomes); maxP?.addEventListener("input", filterHomes);
$("[data-loan]")?.addEventListener("submit", (e) => { e.preventDefault(); const f = e.target; const r = f.tasa.value / 100 / 12, n = f.anios.value * 12, P = +f.monto.value; const c = r ? (P * r) / (1 - (1 + r) ** -n) : P / n; $("[data-loan-result]").textContent = "Cuota mensual aprox.: " + money(Math.round(c)); });

// Inscripción a cursos
const enrolled = new Set(JSON.parse(localStorage.getItem("depof-cursos") || "[]"));
$$("[data-enroll]").forEach((b) => { const sync = () => (b.textContent = enrolled.has(b.dataset.enroll) ? "✓ Inscrito" : "Inscribirme"); sync(); b.addEventListener("click", () => { const n = b.dataset.enroll; enrolled.has(n) ? enrolled.delete(n) : enrolled.add(n); localStorage.setItem("depof-cursos", JSON.stringify([...enrolled])); sync(); toast(enrolled.has(n) ? "¡Inscrito en " + n + "!" : "Inscripción cancelada"); }); });

// Cuenta regresiva
const cd = $("[data-countdown]");
if (cd) { const end = new Date(cd.dataset.countdown).getTime(); const tick = () => { const d = Math.max(0, end - Date.now()); $("[data-d]", cd).textContent = Math.floor(d / 864e5); $("[data-h]", cd).textContent = Math.floor((d / 36e5) % 24); $("[data-m]", cd).textContent = Math.floor((d / 6e4) % 60); $("[data-s]", cd).textContent = Math.floor((d / 1e3) % 60); }; tick(); setInterval(tick, 1000); }

// Reserva de hotel: noches × precio
const stay = $("[data-stay]");
if (stay) {
  const calc = () => { const a = new Date(stay.in.value), b = new Date(stay.out.value); const n = Math.round((b - a) / 864e5); $("[data-stay-result]").textContent = n > 0 ? n + " noche(s) · Total " + money(n * +stay.hab.value) : "Elige tus fechas para ver el total."; return n; };
  stay.addEventListener("input", calc);
  stay.addEventListener("submit", (e) => { e.preventDefault(); if (calc() <= 0) { toast("La salida debe ser después de la llegada"); return; } const ok = $(".ok", stay); ok.hidden = false; toast("¡Reserva confirmada!"); });
  $$("[data-room]").forEach((b) => b.addEventListener("click", () => { $("[data-room-select]").value = b.dataset.price; calc(); $("#reservar").scrollIntoView({ behavior: "smooth" }); }));
}
`;
  return { "index.html": html, "style.css": css, "script.js": js };
}

/** Une los tres archivos en una sola página para la vista previa dentro del selector. */
export function inlineTemplate(files: TemplateFiles): string {
  return files["index.html"]
    .replace('<link rel="stylesheet" href="style.css">', () => `<style>${files["style.css"]}</style>`)
    .replace('<script src="script.js"></script>', () => `<script>${files["script.js"].replace(/<\/script/gi, "<\\/script")}</script>`);
}
