// Más tecnologías en la vista previa de Depof (todo en el navegador, sin servidor ni API keys):
//  · Librerías clásicas que se cargan solas al usarlas en una web HTML (jQuery, Chart.js, D3, Leaflet, p5.js,
//    Swiper, AOS, Font Awesome, Shoelace, Web Awesome, Material Web, Ionic, DaisyUI, UnoCSS, Flowbite, PyScript,
//    Bulma, Pico, UIkit, Materialize, Knockout, Mithril, VanJS, Tippy, Splide, Lenis, Toastify, Notyf, Glide,
//    Tabler Icons y Remix Icon…).
//  · Plantillas y documentos que se ejecutan como página: Handlebars/Mustache, EJS, Nunjucks, Liquid, MDX,
//    AsciiDoc, Graphviz (.dot), Mermaid (.mmd).
//  · Lenguajes reales con WebAssembly: R (webR), WebAssembly de texto (.wat), Scheme y ClojureScript (Scittle).
//  · Apps y webs: Lodash, Luxon, Fuse.js, Grid.js, Tabulator, FullCalendar, Flatpickr, Choices.js, Quill, IMask,
//    html2canvas, jsPDF, SheetJS, GLightbox, VanillaTilt, CountUp, ScrollReveal, Rough.js, Zdog, KAPLAY, MapLibre,
//    Cytoscape y plantillas Twig.
type MoreFile = { path: string; content: string };

const jsd = "https://cdn.jsdelivr.net/npm/";
const script = (src: string, extra = "") => `<script src="${src}"${extra}></script>`;
const moduleScript = (src: string) => `<script type="module" src="${src}"></script>`;
const css = (href: string) => `<link rel="stylesheet" href="${href}">`;
// También escapa lo que no es ASCII: así las tildes y emojis salen bien aunque la página no declare UTF-8.
const json = (value: unknown) => JSON.stringify(value).replace(/[<\u007f-\uffff]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"));
const escScript = (code: string) => code.replace(/<\/script/gi, "<\\/script");

export const MORE_VERSIONS = {
  jquery: "4.1.0", chartjs: "4.6.4", d3: "7.9.2", leaflet: "1.9.4", p5: "2.4.0", swiper: "14.6.0", aos: "2.3.4",
  animatecss: "4.1.1", fontawesome: "7.3.1", bootstrapIcons: "1.13.2", lucide: "1.97.0", iconify: "3.0.5", confetti: "1.9.4",
  anime3: "3.2.2", anime: "5.1.0", tone: "15.1.22", howler: "2.2.4", dotlottie: "0.12.5", lottiePlayer: "2.0.12",
  modelViewer: "4.4.0", hyperscript: "0.9.94", petiteVue: "0.4.1", shoelace: "2.20.1", webawesome: "3.16.0",
  materialWeb: "2.5.0", ionic: "9.1.2", flowbite: "5.0.0", daisyui: "5.8.3", unocss: "66.15.0", sortable: "1.15.7",
  sweetalert2: "11.27.1", typed: "3.0.0", tsparticles: "4.6.0", katex: "0.19.6", highlight: "11.13.0", axios: "1.23.0",
  dayjs: "1.11.23", plotly: "4.4.0", echarts: "6.1.0", apexcharts: "8.10.2", fabric: "7.4.0", konva: "10.14.0",
  babylon: "9.40.0", aframe: "1.8.0", pyscript: "0.7.31", handlebars: "4.7.10", ejs: "7.0.2", nunjucks: "3.2.5",
  liquid: "10.31.2", mdx: "3.2.0", react: "19.2.0", asciidoctor: "4.4.0", viz: "3.32.0", mermaid: "13.0.0",
  webr: "0.6.1", wabt: "1.0.39", biwascheme: "0.8.3",
  // Interfaces extra (31-dic): frameworks CSS, UI reactiva ligera, sliders, tooltips, avisos e iconos.
  bulma: "1.0.4", pico: "2.1.1", uikit: "3.25.34", materialize: "2.4.0", knockout: "3.5.3", mithril: "2.3.8",
  van: "1.6.2", tippy: "6.3.7", popper: "2.11.8", splide: "4.1.4", lenis: "1.3.32", toastify: "1.12.0",
  notyf: "3.10.0", glide: "3.7.1", tabler: "3.65.0", remixicon: "4.9.1",
  // Apps y webs (31-dic): datos, tablas, calendarios, formularios, editor, PDF/Excel, galerías, efectos, juegos, mapas y grafos.
  lodash: "4.18.1", luxon: "3.7.2", fuse: "7.1.0", gridjs: "6.2.0", tabulator: "6.7.1", fullcalendar: "6.1.22",
  flatpickr: "4.6.13", choices: "11.2.4", quill: "2.0.3", imask: "7.6.1", html2canvas: "1.4.1", jspdf: "4.2.1",
  xlsx: "0.18.5", glightbox: "3.3.1", vanillaTilt: "1.8.1", countup: "2.10.1", scrollreveal: "4.0.9", rough: "4.6.6",
  zdog: "1.1.3", kaplay: "3001.0.19", maplibre: "5.24.2", cytoscape: "3.35.1", twig: "3.0.0", scittle: "0.8.34",
} as const;
const V = MORE_VERSIONS;

type Lib = { test: RegExp; loaded: RegExp; tags: () => string };

// Cada librería se carga solo si el código la usa y no la carga ya (por <script>, <link> o import).
const LIBS: Lib[] = [
  { test: /\bjQuery\s*[(.]|\$\(\s*(?:document|window|function|["'][#.\w<])|\$\.(?:ajax|get|post|getJSON|each|extend|fn)\b/, loaded: /jquery/i, tags: () => script(`${jsd}jquery@${V.jquery}/dist/jquery.min.js`) },
  { test: /\bnew\s+Chart\s*\(/, loaded: /chart(?:\.js|\.umd|js)/i, tags: () => script(`${jsd}chart.js@${V.chartjs}/dist/chart.umd.min.js`) },
  { test: /\bd3\.(?:select|selectAll|scale\w*|line|area|arc|pie|json|csv|tsv|axis\w*|forceSimulation|geo\w*|hierarchy|tree|max|min|extent|range|zoom|drag|transition|interpolate\w*|schemeCategory10|stack)\b/, loaded: /\/d3(?:@|\.)/i, tags: () => script(`${jsd}d3@${V.d3}/dist/d3.min.js`) },
  { test: /\bL\.(?:map|tileLayer|marker|circle|circleMarker|polygon|polyline|rectangle|geoJSON|layerGroup|icon|divIcon|latLng|popup|control)\s*\(/, loaded: /leaflet/i, tags: () => css(`${jsd}leaflet@${V.leaflet}/dist/leaflet.css`) + script(`${jsd}leaflet@${V.leaflet}/dist/leaflet.js`) },
  { test: /\bfunction\s+setup\s*\(\s*\)[\s\S]*\bcreateCanvas\s*\(|\bnew\s+p5\s*\(/, loaded: /\/p5(?:@|\.)/i, tags: () => script(`${jsd}p5@${V.p5}/lib/p5.min.js`) },
  { test: /\bnew\s+Swiper\s*\(/, loaded: /swiper/i, tags: () => css(`${jsd}swiper@${V.swiper}/swiper-bundle.min.css`) + script(`${jsd}swiper@${V.swiper}/swiper-bundle.min.js`) },
  { test: /<swiper-container\b/, loaded: /swiper/i, tags: () => script(`${jsd}swiper@${V.swiper}/swiper-element-bundle.min.js`) },
  { test: /\bdata-aos=|\bAOS\.init\s*\(/, loaded: /\/aos(?:@|\.)/i, tags: () => css(`${jsd}aos@${V.aos}/dist/aos.css`) + script(`${jsd}aos@${V.aos}/dist/aos.js`) + "<script>addEventListener('load',()=>{if(window.AOS&&!window.__depofAos){window.__depofAos=1;AOS.init()}})</script>" },
  { test: /\banimate__(?:animated|[a-z])/, loaded: /animate(?:\.min)?\.css/i, tags: () => css(`${jsd}animate.css@${V.animatecss}/animate.min.css`) },
  { test: /\b(?:fa-solid|fa-regular|fa-brands|fa-light|fas|far|fab|fa)\s+fa-[a-z0-9-]+/, loaded: /font-?awesome|kit\.fontawesome/i, tags: () => css(`${jsd}@fortawesome/fontawesome-free@${V.fontawesome}/css/all.min.css`) },
  { test: /\bbi\s+bi-[a-z0-9-]+/, loaded: /bootstrap-icons/i, tags: () => css(`${jsd}bootstrap-icons@${V.bootstrapIcons}/font/bootstrap-icons.min.css`) },
  { test: /\bmaterial-symbols-(?:outlined|rounded|sharp)\b/, loaded: /Material\+Symbols/i, tags: () => css("https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&family=Material+Symbols+Rounded:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&family=Material+Symbols+Sharp:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200") },
  { test: /\bclass=["'][^"']*\bmaterial-icons\b/, loaded: /Material\+Icons/i, tags: () => css("https://fonts.googleapis.com/icon?family=Material+Icons") },
  { test: /\bdata-lucide=|\blucide\.createIcons\s*\(/, loaded: /lucide/i, tags: () => script(`${jsd}lucide@${V.lucide}/dist/umd/lucide.min.js`) + "<script>addEventListener('load',()=>{window.lucide&&lucide.createIcons()})</script>" },
  { test: /<iconify-icon\b/, loaded: /iconify-icon/i, tags: () => script(`${jsd}iconify-icon@${V.iconify}/dist/iconify-icon.min.js`) },
  { test: /\bconfetti\s*\(/, loaded: /confetti/i, tags: () => script(`${jsd}canvas-confetti@${V.confetti}/dist/confetti.browser.js`) },
  { test: /\banime\s*\(\s*\{/, loaded: /anime(?:js)?[@./]/i, tags: () => script(`${jsd}animejs@${V.anime3}/lib/anime.min.js`) },
  { test: /\banime\.(?:animate|createTimeline|createTimer|createAnimatable|createDraggable|createScope|stagger|utils|svg|onScroll|text|splitText)\b/, loaded: /anime(?:js)?[@./]/i, tags: () => script(`${jsd}animejs@${V.anime}/dist/bundles/anime.umd.min.js`) },
  { test: /\bTone\.(?:Synth|PolySynth|MonoSynth|MembraneSynth|MetalSynth|FMSynth|AMSynth|NoiseSynth|PluckSynth|Sampler|Player|Players|start|Transport|getTransport|now|getDestination|Loop|Sequence|Part|Oscillator|Gain|Reverb|Filter|Frequency)\b/, loaded: /\/tone(?:@|\.)|Tone\.js/i, tags: () => script(`${jsd}tone@${V.tone}/build/Tone.js`) },
  { test: /\bnew\s+Howl\s*\(|\bHowler\./, loaded: /howler/i, tags: () => script(`${jsd}howler@${V.howler}/dist/howler.min.js`) },
  { test: /<dotlottie-wc\b/, loaded: /dotlottie-wc/i, tags: () => moduleScript(`https://esm.sh/@lottiefiles/dotlottie-wc@${V.dotlottie}`) },
  { test: /<lottie-player\b/, loaded: /lottie-player/i, tags: () => script(`${jsd}@lottiefiles/lottie-player@${V.lottiePlayer}/dist/lottie-player.js`) },
  { test: /<model-viewer\b/, loaded: /model-viewer/i, tags: () => moduleScript(`${jsd}@google/model-viewer@${V.modelViewer}/dist/model-viewer.min.js`) },
  { test: /\s_=["'](?:on |init\b|set |toggle |add |remove |put |call |wait |send |go |fetch |log )/, loaded: /hyperscript/i, tags: () => script(`${jsd}hyperscript.org@${V.hyperscript}/dist/_hyperscript.min.js`) },
  { test: /\bv-scope\b/, loaded: /petite-vue/i, tags: () => script(`${jsd}petite-vue@${V.petiteVue}/dist/petite-vue.iife.js`, " defer init") },
  { test: /<sl-[a-z]/, loaded: /shoelace/i, tags: () => css(`${jsd}@shoelace-style/shoelace@${V.shoelace}/cdn/themes/light.css`) + moduleScript(`${jsd}@shoelace-style/shoelace@${V.shoelace}/cdn/shoelace-autoloader.js`) },
  { test: /<wa-[a-z]/, loaded: /webawesome/i, tags: () => css(`${jsd}@awesome.me/webawesome@${V.webawesome}/dist-cdn/styles/webawesome.css`) + moduleScript(`${jsd}@awesome.me/webawesome@${V.webawesome}/dist-cdn/webawesome.loader.js`) },
  { test: /<md-(?:filled|outlined|text|elevated|filled-tonal|checkbox|switch|slider|radio|icon|fab|branded-fab|chip-set|assist-chip|filter-chip|input-chip|suggestion-chip|list|menu|dialog|tabs|primary-tab|secondary-tab|circular-progress|linear-progress|ripple|elevation|focus-ring|divider)\b/, loaded: /@material\/web/i, tags: () => css("https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&family=Material+Symbols+Outlined") + `<script type="module">import "https://esm.sh/@material/web@${V.materialWeb}/all.js";</script><style>:root{font-family:Roboto,system-ui,sans-serif}</style>` },
  { test: /<ion-[a-z]/, loaded: /@ionic\/core/i, tags: () => css(`${jsd}@ionic/core@${V.ionic}/css/ionic.bundle.css`) + moduleScript(`${jsd}@ionic/core@${V.ionic}/dist/ionic/ionic.esm.js`) },
  { test: /\bdata-(?:modal|dropdown|drawer|collapse|accordion|tooltip|popover|tabs|carousel|dismiss|dial)-(?:toggle|target|trigger|placement|show|hide)\b|\bflowbite\b/i, loaded: /flowbite(?:@[\d.]+)?\/dist/i, tags: () => css(`${jsd}flowbite@${V.flowbite}/dist/flowbite.min.css`) + script(`${jsd}flowbite@${V.flowbite}/dist/flowbite.min.js`) },
  { test: /\bdaisyui\b|\b(?:btn-ghost|btn-neutral|btn-accent|navbar-start|navbar-end|drawer-content|drawer-side|card-title|stat-value|stat-title|mockup-(?:code|browser|phone|window)|badge-(?:primary|secondary|accent|neutral|ghost)|toggle-(?:primary|success)|input-bordered|select-bordered|join-item|menu-title|hero-content|footer-center)\b/i, loaded: /daisyui(?:@[\d.]+)?\/[\w.]*\.css/i, tags: () => css(`${jsd}daisyui@${V.daisyui}/daisyui.css`) + css(`${jsd}daisyui@${V.daisyui}/themes.css`) },
  { test: /\bunocss\b|\bun-cloak\b/i, loaded: /@unocss\/runtime/i, tags: () => script(`${jsd}@unocss/runtime@${V.unocss}/uno.global.js`) },
  { test: /\bnew\s+Sortable\s*\(|\bSortable\.create\s*\(/, loaded: /sortable/i, tags: () => script(`${jsd}sortablejs@${V.sortable}/Sortable.min.js`) },
  { test: /\bSwal\.(?:fire|mixin)\s*\(/, loaded: /sweetalert/i, tags: () => script(`${jsd}sweetalert2@${V.sweetalert2}/dist/sweetalert2.all.min.js`) },
  { test: /\bnew\s+Typed\s*\(/, loaded: /typed(?:\.js|\.umd|js)/i, tags: () => script(`${jsd}typed.js@${V.typed}/dist/typed.umd.js`) },
  { test: /\btsParticles\.load\s*\(/, loaded: /tsparticles/i, tags: () => script(`${jsd}@tsparticles/all@${V.tsparticles}/tsparticles.all.bundle.min.js`) },
  { test: /\bkatex\.render(?:ToString)?\s*\(|\brenderMathInElement\s*\(|\$\$[^$]*\\(?:frac|sum|int|sqrt|alpha|beta|pi|cdot|lim|infty|begin)\b/, loaded: /katex/i, tags: () => css(`${jsd}katex@${V.katex}/dist/katex.min.css`) + script(`${jsd}katex@${V.katex}/dist/katex.min.js`) + script(`${jsd}katex@${V.katex}/dist/contrib/auto-render.min.js`) + "<script>addEventListener('load',()=>{window.renderMathInElement&&renderMathInElement(document.body,{delimiters:[{left:'$$',right:'$$',display:true},{left:'\\\\[',right:'\\\\]',display:true},{left:'\\\\(',right:'\\\\)',display:false}]})})</script>" },
  { test: /\bhljs\.|<code\s+class=["'][^"']*\blanguage-[a-z]/, loaded: /highlight(?:\.min)?\.js|highlightjs/i, tags: () => css(`${jsd}@highlightjs/cdn-assets@${V.highlight}/styles/github-dark.min.css`) + script(`${jsd}@highlightjs/cdn-assets@${V.highlight}/highlight.min.js`) + "<script>addEventListener('load',()=>{window.hljs&&!window.Prism&&hljs.highlightAll()})</script>" },
  { test: /\baxios(?:\.(?:get|post|put|patch|delete|head|create|request|all)\s*\(|\s*\()/, loaded: /axios/i, tags: () => script(`${jsd}axios@${V.axios}/dist/axios.min.js`) },
  { test: /\bdayjs\s*\(/, loaded: /dayjs/i, tags: () => script(`${jsd}dayjs@${V.dayjs}/dayjs.min.js`) },
  { test: /\bPlotly\.(?:newPlot|react|plot|restyle|relayout)\s*\(/, loaded: /plotly/i, tags: () => script(`${jsd}plotly.js-dist-min@${V.plotly}/plotly.min.js`) },
  { test: /\becharts\.init\s*\(/, loaded: /echarts/i, tags: () => script(`${jsd}echarts@${V.echarts}/dist/echarts.min.js`) },
  { test: /\bnew\s+ApexCharts\s*\(/, loaded: /apexcharts/i, tags: () => script(`${jsd}apexcharts@${V.apexcharts}/dist/apexcharts.min.js`) },
  { test: /\bnew\s+fabric\.[A-Z]/, loaded: /fabric/i, tags: () => script(`${jsd}fabric@${V.fabric}/dist/index.min.js`) },
  { test: /\bnew\s+Konva\.[A-Z]/, loaded: /konva/i, tags: () => script(`${jsd}konva@${V.konva}/konva.min.js`) },
  { test: /\bBABYLON\.[A-Z]/, loaded: /babylon/i, tags: () => script(`${jsd}babylonjs@${V.babylon}/babylon.js`) },
  { test: /<a-scene\b/, loaded: /aframe/i, tags: () => script(`${jsd}aframe@${V.aframe}/dist/aframe-v${V.aframe}.min.js`) },
  // ── Interfaces extra ──
  { test: /\bclass=["'][^"']*\b(?:is-(?:primary|link|info|success|warning|danger)\b[^"']*\b(?:button|notification|tag|hero|title)|(?:button|notification|tag|hero|navbar)\b[^"']*\bis-(?:primary|link|info|success|warning|danger|light|dark))|\bbulma\b/i, loaded: /bulma/i, tags: () => css(`${jsd}bulma@${V.bulma}/css/bulma.min.css`) },
  { test: /\bpico(?:css)?\b|<html[^>]+data-theme=["'](?:light|dark)["'][^>]*>[\s\S]*<main\s+class=["']container["']/i, loaded: /pico(?:\.min)?\.css|@picocss/i, tags: () => css(`${jsd}@picocss/pico@${V.pico}/css/pico.min.css`) },
  { test: /\buk-(?:grid|navbar|card|button|modal|slider|slideshow|icon|nav|dropdown|sticky|scrollspy|lightbox|accordion|switcher|tab|offcanvas|container|section|flex|width|margin|padding|text|heading|alert|toggle|parallax)\b/, loaded: /uikit/i, tags: () => css(`${jsd}uikit@${V.uikit}/dist/css/uikit.min.css`) + script(`${jsd}uikit@${V.uikit}/dist/js/uikit.min.js`) + script(`${jsd}uikit@${V.uikit}/dist/js/uikit-icons.min.js`) },
  { test: /\bM\.AutoInit\s*\(|\bM\.(?:Modal|Sidenav|Dropdown|Carousel|Tabs|Toast|toast|Tooltip|Collapsible|FormSelect|Datepicker)\b|\bwaves-effect\b/, loaded: /materialize/i, tags: () => css(`${jsd}@materializecss/materialize@${V.materialize}/dist/css/materialize.min.css`) + script(`${jsd}@materializecss/materialize@${V.materialize}/dist/js/materialize.min.js`) },
  { test: /\bko\.(?:applyBindings|observable|observableArray|computed|pureComputed)\s*\(/, loaded: /knockout/i, tags: () => script(`${jsd}knockout@${V.knockout}/build/output/knockout-latest.js`) },
  { test: /\bm\.(?:mount|render|route|redraw|request)\s*\(/, loaded: /mithril/i, tags: () => script(`${jsd}mithril@${V.mithril}/mithril.min.js`) },
  { test: /\bvan\.(?:add|tags|state|derive|hydrate)\b/, loaded: /vanjs|\/van-[\d.]+/i, tags: () => script(`https://cdn.jsdelivr.net/gh/vanjs-org/van/public/van-${V.van}.nomodule.min.js`) },
  { test: /\btippy\s*\(/, loaded: /tippy/i, tags: () => script(`${jsd}@popperjs/core@${V.popper}/dist/umd/popper.min.js`) + script(`${jsd}tippy.js@${V.tippy}/dist/tippy-bundle.umd.min.js`) },
  { test: /\bnew\s+Splide\s*\(/, loaded: /splide/i, tags: () => css(`${jsd}@splidejs/splide@${V.splide}/dist/css/splide.min.css`) + script(`${jsd}@splidejs/splide@${V.splide}/dist/js/splide.min.js`) },
  { test: /\bnew\s+Lenis\s*\(/, loaded: /lenis/i, tags: () => css(`${jsd}lenis@${V.lenis}/dist/lenis.css`) + script(`${jsd}lenis@${V.lenis}/dist/lenis.min.js`) },
  { test: /\bToastify\s*\(\s*\{/, loaded: /toastify/i, tags: () => css(`${jsd}toastify-js@${V.toastify}/src/toastify.min.css`) + script(`${jsd}toastify-js@${V.toastify}/src/toastify.min.js`) },
  { test: /\bnew\s+Notyf\s*\(/, loaded: /notyf/i, tags: () => css(`${jsd}notyf@${V.notyf}/notyf.min.css`) + script(`${jsd}notyf@${V.notyf}/notyf.min.js`) },
  { test: /\bnew\s+Glide\s*\(/, loaded: /glide/i, tags: () => css(`${jsd}@glidejs/glide@${V.glide}/dist/css/glide.core.min.css`) + script(`${jsd}@glidejs/glide@${V.glide}/dist/glide.min.js`) },
  { test: /\bti\s+ti-[a-z0-9-]+/, loaded: /tabler-icons|icons-webfont/i, tags: () => css(`${jsd}@tabler/icons-webfont@${V.tabler}/dist/tabler-icons.min.css`) },
  { test: /\bri-[a-z0-9-]+-(?:line|fill)\b/, loaded: /remixicon/i, tags: () => css(`${jsd}remixicon@${V.remixicon}/fonts/remixicon.css`) },
  // ── Apps y webs ──
  { test: /\b_\.(?:debounce|throttle|cloneDeep|groupBy|sortBy|orderBy|uniq|uniqBy|chunk|shuffle|sample|range|merge|pick|omit|keyBy|flatten|flattenDeep|isEqual|capitalize|camelCase|kebabCase|snakeCase|random|times|sum|sumBy|maxBy|minBy|countBy|partition|difference|intersection|zip|debounce)\s*\(/, loaded: /lodash|underscore/i, tags: () => script(`${jsd}lodash@${V.lodash}/lodash.min.js`) },
  { test: /\bluxon\.(?:DateTime|Duration|Interval|Settings|Info)\b/, loaded: /luxon/i, tags: () => script(`${jsd}luxon@${V.luxon}/build/global/luxon.min.js`) },
  { test: /\bnew\s+Fuse\s*\(/, loaded: /fuse(?:\.js|js|\.min|\.basic|@)/i, tags: () => script(`${jsd}fuse.js@${V.fuse}/dist/fuse.min.js`) },
  { test: /\bnew\s+gridjs\.Grid\s*\(/, loaded: /gridjs/i, tags: () => css(`${jsd}gridjs@${V.gridjs}/dist/theme/mermaid.min.css`) + script(`${jsd}gridjs@${V.gridjs}/dist/gridjs.umd.js`) },
  { test: /\bnew\s+Tabulator\s*\(/, loaded: /tabulator/i, tags: () => css(`${jsd}tabulator-tables@${V.tabulator}/dist/css/tabulator.min.css`) + script(`${jsd}tabulator-tables@${V.tabulator}/dist/js/tabulator.min.js`) },
  { test: /\bnew\s+FullCalendar\.Calendar\s*\(/, loaded: /fullcalendar/i, tags: () => script(`${jsd}fullcalendar@${V.fullcalendar}/index.global.min.js`) },
  { test: /\bflatpickr\s*\(/, loaded: /flatpickr/i, tags: () => css(`${jsd}flatpickr@${V.flatpickr}/dist/flatpickr.min.css`) + script(`${jsd}flatpickr@${V.flatpickr}/dist/flatpickr.min.js`) },
  { test: /\bnew\s+Choices\s*\(/, loaded: /choices(?:\.js|\.min)/i, tags: () => css(`${jsd}choices.js@${V.choices}/public/assets/styles/choices.min.css`) + script(`${jsd}choices.js@${V.choices}/public/assets/scripts/choices.min.js`) },
  { test: /\bnew\s+Quill\s*\(/, loaded: /quill/i, tags: () => css(`${jsd}quill@${V.quill}/dist/quill.snow.css`) + script(`${jsd}quill@${V.quill}/dist/quill.js`) },
  { test: /\bIMask\s*\(/, loaded: /imask/i, tags: () => script(`${jsd}imask@${V.imask}/dist/imask.min.js`) },
  { test: /\bhtml2canvas\s*\(/, loaded: /html2canvas/i, tags: () => script(`${jsd}html2canvas@${V.html2canvas}/dist/html2canvas.min.js`) },
  { test: /\bjspdf\.jsPDF\b|\bwindow\.jspdf\b/, loaded: /jspdf/i, tags: () => script(`${jsd}jspdf@${V.jspdf}/dist/jspdf.umd.min.js`) },
  { test: /\bXLSX\.(?:utils|read|readFile|write|writeFile|writeFileXLSX)\b/, loaded: /xlsx|sheetjs/i, tags: () => script(`${jsd}xlsx@${V.xlsx}/dist/xlsx.full.min.js`) },
  { test: /\bGLightbox\s*\(/, loaded: /glightbox/i, tags: () => css(`${jsd}glightbox@${V.glightbox}/dist/css/glightbox.min.css`) + script(`${jsd}glightbox@${V.glightbox}/dist/js/glightbox.min.js`) },
  { test: /\bdata-tilt\b|\bVanillaTilt\.init\s*\(/, loaded: /vanilla-tilt/i, tags: () => script(`${jsd}vanilla-tilt@${V.vanillaTilt}/dist/vanilla-tilt.min.js`) },
  { test: /\bnew\s+countUp\.CountUp\s*\(/, loaded: /countup/i, tags: () => script(`${jsd}countup.js@${V.countup}/dist/countUp.umd.js`) },
  { test: /\bScrollReveal\s*\(/, loaded: /scrollreveal/i, tags: () => script(`${jsd}scrollreveal@${V.scrollreveal}/dist/scrollreveal.min.js`) },
  { test: /\brough\.(?:canvas|svg|generator)\s*\(/, loaded: /roughjs|rough(?:\.min)?\.js/i, tags: () => script(`${jsd}roughjs@${V.rough}/bundled/rough.js`) },
  { test: /\bnew\s+Zdog\.[A-Z]/, loaded: /zdog/i, tags: () => script(`${jsd}zdog@${V.zdog}/dist/zdog.dist.min.js`) },
  { test: /\bkaplay\s*\(/, loaded: /kaplay/i, tags: () => script(`${jsd}kaplay@${V.kaplay}/dist/kaplay.js`) },
  { test: /\bnew\s+maplibregl\.Map\s*\(/, loaded: /maplibre/i, tags: () => css(`${jsd}maplibre-gl@${V.maplibre}/dist/maplibre-gl.css`) + script(`${jsd}maplibre-gl@${V.maplibre}/dist/maplibre-gl.js`) },
  { test: /\bcytoscape\s*\(\s*\{/, loaded: /cytoscape/i, tags: () => script(`${jsd}cytoscape@${V.cytoscape}/dist/cytoscape.min.js`) },
  { test: /<script[^>]+type=["'](?:py|mpy|py-editor|mpy-editor)["']|<(?:py|mpy)-(?:script|config|repl)\b/, loaded: /pyscript/i, tags: () => css(`${jsd}@pyscript/core@${V.pyscript}/dist/core.css`) + moduleScript(`${jsd}@pyscript/core@${V.pyscript}/dist/core.js`) },
];

/** Etiquetas <script>/<link> de las librerías que usa el código y que todavía no carga. */
export function moreLibraryTags(source: string) {
  const tags: string[] = [];
  const loadedBy = (re: RegExp) => new RegExp(`<(?:script|link)[^>]+(?:src|href)=["'][^"']*(?:${re.source})`, "i").test(source) || new RegExp(`(?:from|import)\\s*\\(?\\s*["'][^"']*(?:${re.source})`, "i").test(source);
  for (const lib of LIBS) if (lib.test.test(source) && !loadedBy(lib.loaded)) tags.push(lib.tags());
  return tags.join("\n");
}

// ───────────────────────── Plantillas, documentos y lenguajes por extensión ─────────────────────────

export const MORE_FILE = /\.(hbs|handlebars|mustache|ejs|njk|nunjucks|liquid|twig|mdx|adoc|asciidoc|dot|gv|mmd|mermaid|r|wat|scm|ss|cljs)$/i;
const TEMPLATE_INDEX = /^index\.(hbs|handlebars|mustache|ejs|njk|nunjucks|liquid|twig|mdx|adoc|asciidoc)$/i;

const ERR_STYLE = "<style>.depof-err{margin:16px;padding:14px;border-radius:10px;background:#fef2f2;color:#991b1b;font:13px/1.5 ui-monospace,monospace;white-space:pre-wrap}</style>";
const errorJs = (label: string) => `(e)=>{document.body.insertAdjacentHTML("beforeend",'<pre class="depof-err"></pre>');document.body.lastElementChild.textContent=${json(label + ": ")}+(e&&e.message||e)}`;

/** Datos para las plantillas: <nombre>.json al lado o data.json en la raíz. */
function templateData(path: string, files: MoreFile[]) {
  const base = path.replace(/\.[^./]+$/, "");
  const raw = files.find((f) => f.path === base + ".json")?.content ?? files.find((f) => f.path === "data.json")?.content;
  if (!raw) return {};
  try { return JSON.parse(raw); } catch { return {}; }
}

function templateFiles(files: MoreFile[], ext: RegExp) {
  return Object.fromEntries(files.filter((f) => ext.test(f.path)).map((f) => [f.path, f.content]));
}

/** El HTML que produce una plantilla reemplaza el documento, igual que si lo enviara un servidor. */
const WRITE_HTML = "const __write=(h)=>{document.open();document.write(h);document.close();};";

function templatePage(kind: string, path: string, code: string, files: MoreFile[], shim: string) {
  const data = json(templateData(path, files));
  const head = shim + ERR_STYLE;
  if (kind === "hbs") {
    const partials = json(templateFiles(files, /\.(hbs|handlebars|mustache)$/i));
    return head + script(`${jsd}handlebars@${V.handlebars}/dist/handlebars.min.js`) + `<script>${WRITE_HTML}try{const parts=${partials};for(const [p,src] of Object.entries(parts)){const n=p.replace(/\\.[^.]+$/,"");Handlebars.registerPartial(n,src);Handlebars.registerPartial(n.split("/").pop(),src);Handlebars.registerPartial(n.replace(/^(partials|views|templates)\\//,""),src);}__write(Handlebars.compile(${json(code)})(${data}));}catch(e){(${errorJs("Handlebars")})(e)}</script>`;
  }
  if (kind === "ejs") {
    const all = json(templateFiles(files, /\.ejs$/i));
    return head + script(`${jsd}ejs@${V.ejs}/ejs.min.js`) + `<script>${WRITE_HTML}try{const all=${all};const find=(n)=>{n=n.replace(/^\\.?\\/+/,"");return all[n]??all[n+".ejs"]??all["views/"+n]??all["views/"+n+".ejs"]??all["partials/"+n]??all["partials/"+n+".ejs"];};__write(ejs.render(${json(code)},${data},{includer:(orig)=>{const t=find(orig);return t===undefined?undefined:{template:t}}}));}catch(e){(${errorJs("EJS")})(e)}</script>`;
  }
  if (kind === "njk") {
    const all = json(templateFiles(files, /\.(njk|nunjucks|html)$/i));
    return head + script(`${jsd}nunjucks@${V.nunjucks}/browser/nunjucks.min.js`) + `<script>${WRITE_HTML}try{const all=${all};const Loader=nunjucks.Loader.extend({getSource(n){n=n.replace(/^\\.?\\/+/,"");const k=[n,"templates/"+n,"views/"+n].find((p)=>all[p]!==undefined);return k?{src:all[k],path:k,noCache:true}:null}});const env=new nunjucks.Environment(new Loader(),{autoescape:true});__write(env.renderString(${json(code)},${data}));}catch(e){(${errorJs("Nunjucks")})(e)}</script>`;
  }
  if (kind === "liquid") {
    const all = json(templateFiles(files, /\.(liquid|html)$/i));
    return head + script(`${jsd}liquidjs@${V.liquid}/dist/liquid.browser.min.js`) + `<script>${WRITE_HTML}(async()=>{try{const all=${all};const t={};for(const [p,s] of Object.entries(all)){t[p]=s;t[p.replace(/^(_includes|snippets|includes|_layouts|layouts)\\//,"")]=s;}const engine=new liquidjs.Liquid({templates:t,extname:".liquid"});__write(await engine.parseAndRender(${json(code)},${data}));}catch(e){(${errorJs("Liquid")})(e)}})()</script>`;
  }
  if (kind === "twig") {
    const all = json(templateFiles(files, /\.(twig|html)$/i));
    return head + script(`${jsd}twig@${V.twig}/twig.min.js`) + `<script>${WRITE_HTML}try{const all=${all};const seen=new Set();for(const [p,src] of Object.entries(all)){for(const id of [p,p.split("/").pop(),p.replace(/^(templates|views|partials|_includes)\\//,"")]){if(seen.has(id))continue;seen.add(id);try{Twig.twig({id,data:src,allowInlineIncludes:true,rethrow:true});}catch(_e){}}}__write(Twig.twig({data:${json(code)},allowInlineIncludes:true,rethrow:true}).render(${data}));}catch(e){(${errorJs("Twig")})(e)}</script>`;
  }
  return "";
}

const DOC_STYLE = "<style>:root{color-scheme:light dark}body{margin:0;font:16px/1.65 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}#doc{max-width:860px;margin:0 auto;padding:32px 22px 64px}#doc pre{background:color-mix(in srgb,CanvasText 7%,Canvas);padding:14px;border-radius:10px;overflow:auto}#doc img{max-width:100%}#doc table{border-collapse:collapse}#doc th,#doc td{border:1px solid color-mix(in srgb,CanvasText 18%,transparent);padding:6px 12px}</style>";

/** MDX: Markdown con componentes React. Los imports de paquetes npm se cargan desde esm.sh. */
function mdxPage(code: string, shim: string) {
  const src = code.replace(/(\bfrom\s*|\bimport\s*)["']([^"'./][^"']*)["']/g, (_m, kw: string, spec: string) => `${kw}"https://esm.sh/${spec}?external=react,react-dom"`);
  const map = { imports: { react: `https://esm.sh/react@${V.react}`, "react/": `https://esm.sh/react@${V.react}/`, "react-dom": `https://esm.sh/react-dom@${V.react}?external=react`, "react-dom/": `https://esm.sh/react-dom@${V.react}&external=react/` } };
  return shim + DOC_STYLE + ERR_STYLE + `<script type="importmap">${json(map)}</script><div id="doc">⏳ Cargando MDX…</div><script type="module">
try {
  const { evaluate } = await import("https://esm.sh/@mdx-js/mdx@${V.mdx}?external=react");
  const runtime = await import("react/jsx-runtime");
  const React = await import("react");
  const { createRoot } = await import("react-dom/client");
  const mod = await evaluate(${json(src)}, { ...runtime, useDynamicImport: true, baseUrl: location.href });
  const el = document.getElementById("doc"); el.textContent = "";
  createRoot(el).render(React.createElement(mod.default));
} catch (e) { document.getElementById("doc").textContent = ""; (${errorJs("MDX")})(e); }
</script>`;
}

function asciidocPage(code: string, shim: string) {
  const base = `${jsd}@asciidoctor/core@${V.asciidoctor}`;
  return shim + DOC_STYLE + ERR_STYLE + css(`${base}/data/asciidoctor-default.css`) + `<div id="doc"></div><script type="module">try{const { convert } = await import("${base}/build/browser/index.min.js");document.getElementById("doc").innerHTML=await convert(${json(code)},{standalone:false,safe:"safe",attributes:{showtitle:true}});}catch(e){(${errorJs("AsciiDoc")})(e)}</script>`;
}

function graphvizPage(code: string, shim: string) {
  return shim + ERR_STYLE + "<style>body{margin:0;display:grid;place-items:center;min-height:100vh;background:#fff}svg{max-width:100%;height:auto}</style>" + script(`${jsd}@viz-js/viz@${V.viz}/dist/viz-global.js`) + `<div id="out">⏳ Graphviz…</div><script>Viz.instance().then((viz)=>{const o=document.getElementById("out");o.textContent="";o.appendChild(viz.renderSVGElement(${json(code)}));}).catch(${errorJs("Graphviz")})</script>`;
}

function mermaidPage(code: string, shim: string) {
  return shim + ERR_STYLE + "<style>body{margin:0;display:grid;place-items:center;min-height:100vh}</style>" + `<pre class="mermaid" id="m"></pre><script type="module">try{document.getElementById("m").textContent=${json(code)};const m=(await import("${jsd}mermaid@${V.mermaid}/dist/mermaid.esm.min.mjs")).default;m.initialize({startOnLoad:false});await m.run({querySelector:"#m"});}catch(e){(${errorJs("Mermaid")})(e)}</script>`;
}

const CONSOLE = "<style>body{margin:0;background:#0d1117;color:#e6edf3;font:14px ui-monospace,monospace}#out{white-space:pre-wrap;padding:16px}.err{color:#ff7b72}.ok{color:#7ee787}img,canvas{max-width:100%;background:#fff;border-radius:8px;margin:8px 0;display:block}</style><div id=\"out\"></div>";
const CONSOLE_JS = "const out=document.getElementById('out');const write=(t,c)=>{const s=document.createElement('span');if(c)s.className=c;s.textContent=t;out.appendChild(s);};";

/** R real con webR: salida de texto y gráficos (plot, hist, ggplot2 si se instala con webr::install). */
function rPage(code: string, shim: string) {
  return shim + CONSOLE + `<script type="module">${CONSOLE_JS}
write("⏳ Cargando R (webR)…\\n");
try {
  const { WebR } = await import("https://webr.r-wasm.org/v${V.webr}/webr.mjs");
  const webR = new WebR({ interactive: false });
  await webR.init();
  out.textContent = "";
  const shelter = await new webR.Shelter();
  try {
    const res = await shelter.captureR(${json(code)}, { withAutoprint: true, captureStreams: true, captureConditions: false, captureGraphics: { width: 640, height: 420 } });
    for (const line of res.output) write(line.data + "\\n", line.type === "stderr" ? "err" : "");
    for (const img of res.images || []) { const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").drawImage(img, 0, 0); out.appendChild(c); }
    if (!res.output.length && !(res.images || []).length) write("✅ Ejecutado sin salida.", "ok");
  } catch (e) { write(String(e && e.message || e), "err"); }
  finally { shelter.purge(); }
} catch (e) { write("R: " + (e && e.message || e), "err"); }
</script>`;
}

/** WebAssembly de texto (.wat): se compila con wabt y se ejecuta main/_start/run; imports env.log/print. */
function watPage(code: string, shim: string) {
  return shim + CONSOLE + script(`${jsd}wabt@${V.wabt}/index.js`) + `<script type="module">${CONSOLE_JS}
try {
  const wabt = await WabtModule();
  const mod = wabt.parseWat("main.wat", ${json(code)}, { bulk_memory: true, mutable_globals: true, sat_float_to_int: true, sign_extension: true, simd: true, multi_value: true });
  mod.resolveNames(); mod.validate();
  const { buffer } = mod.toBinary({});
  let memory;
  const text = (ptr, len) => new TextDecoder().decode(new Uint8Array((memory || inst.exports.memory).buffer, ptr, len));
  const log = (...a) => write(a.join(" ") + "\\n");
  const imports = new Proxy({}, { get: (_t, ns) => new Proxy({}, { get: (_o, name) => name === "memory" ? (memory ||= new WebAssembly.Memory({ initial: 1 })) : name === "print_str" || name === "log_str" ? (p, l) => write(text(p, l) + "\\n") : log }) });
  const { instance: inst } = await WebAssembly.instantiate(buffer, imports);
  const names = Object.keys(inst.exports);
  write("Exporta: " + (names.join(", ") || "(nada)") + "\\n", "ok");
  const entry = ["main", "_start", "run", "start"].find((n) => typeof inst.exports[n] === "function");
  if (entry) { const r = inst.exports[entry](); write(entry + "() → " + (r === undefined ? "listo" : r) + "\\n", "ok"); }
  window.wasm = inst.exports;
  if (!entry) write("Añade (export \\"main\\" (func …)) para ejecutarlo. Las funciones están en window.wasm.\\n");
} catch (e) { write("WAT: " + (e && e.message || e), "err"); }
</script>`;
}

/** Scheme (BiwaScheme, R7RS): display/print salen en pantalla y se muestra el resultado final. */
function schemePage(code: string, shim: string) {
  return shim + CONSOLE + script(`${jsd}biwascheme@${V.biwascheme}/release/biwascheme-min.js`) + `<script>${CONSOLE_JS}
try {
  BiwaScheme.Port.current_output = new BiwaScheme.Port.CustomOutput((s) => write(s));
  const it = new BiwaScheme.Interpreter((e) => write("\\nScheme: " + (e && e.message || e) + "\\n", "err"));
  it.evaluate(${json(code)}, (r) => { if (r !== undefined && r !== BiwaScheme.undef) write("\\n⇒ " + BiwaScheme.to_write(r) + "\\n", "ok"); });
} catch (e) { write("Scheme: " + (e && e.message || e), "err"); }
</script>`;
}

/** ClojureScript con Scittle (intérprete SCI en el navegador): println sale en pantalla y puede usar el DOM (#app). */
function cljsPage(code: string, shim: string) {
  return shim + CONSOLE + `<div id="app"></div><script>${CONSOLE_JS}const __log=console.log.bind(console),__err=console.error.bind(console);console.log=(...a)=>{write(a.join(" ")+"\\n");__log(...a)};console.error=(...a)=>{write(a.join(" ")+"\\n","err");__err(...a)};addEventListener("error",(e)=>write("ClojureScript: "+(e.message||e.error)+"\\n","err"));</script>` + script(`${jsd}scittle@${V.scittle}/dist/scittle.js`) + `<script type="application/x-scittle">${escScript(code)}</script>`;
}

/** Página para un archivo de estas tecnologías, o null si la extensión no es de aquí. */
export function morePage(path: string, code: string, files: MoreFile[], shim: string): string | null {
  const ext = (path.toLowerCase().match(/\.([a-z]+)$/)?.[1] ?? "");
  if (["hbs", "handlebars", "mustache"].includes(ext)) return templatePage("hbs", path, code, files, shim);
  if (ext === "ejs") return templatePage("ejs", path, code, files, shim);
  if (ext === "njk" || ext === "nunjucks") return templatePage("njk", path, code, files, shim);
  if (ext === "liquid") return templatePage("liquid", path, code, files, shim);
  if (ext === "twig") return templatePage("twig", path, code, files, shim);
  if (ext === "mdx") return mdxPage(code, shim);
  if (ext === "adoc" || ext === "asciidoc") return asciidocPage(code, shim);
  if (ext === "dot" || ext === "gv") return graphvizPage(code, shim);
  if (ext === "mmd" || ext === "mermaid") return mermaidPage(code, shim);
  if (ext === "r") return rPage(code, shim);
  if (ext === "wat") return watPage(code, shim);
  if (ext === "scm" || ext === "ss") return schemePage(code, shim);
  if (ext === "cljs") return cljsPage(code, shim);
  return null;
}

/** Sin index.html, una plantilla index.* (index.hbs, index.ejs, index.njk, index.liquid, index.mdx…) es la página principal. */
export function templateIndex(files: MoreFile[]) {
  if (files.some((f) => f.path === "index.html")) return undefined;
  return files.find((f) => TEMPLATE_INDEX.test(f.path));
}
