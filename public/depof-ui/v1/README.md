# Depof UI 1V

Motor de interfaz de Depof. Un solo archivo, sin dependencias.

```html
<script src="https://depof.lovable.app/depof-ui/v1/depof-ui.js"></script>
```

En los espacios de Depof se carga solo cuando la web usa una etiqueta `<depof-…>` o `DepofUI.`.

| Etiqueta | Atributos |
| --- | --- |
| `<depof-button>` | `variant` (glass, outline, ghost, neon, 3d, white, black), `color` (fire, ocean, mint, gold, violet, rose, night, snow o #hex), `size` (sm, lg, xl), `glow`, `pill`, `block`, `loading`, `disabled`, `sound`, `hover-sound`, `confetti`, `effect`, `href` |
| `<depof-hero>` | `kicker`, `light` (texto blanco), `sub`, `dark` (texto negro grande, separa con ·) |
| `<depof-section>` | `title`, `icon`, `color`, `theme` (light, glass), `glow`, `no-tilt` |
| `<depof-block>` | `mode` (2d, 3d, 4d), `color`, `size`, `spin`, `sound` |
| `<depof-character>` | `animation` (idle, wave, dance, jump, run, celebrate), `color`, `skin` (light, tan, brown, dark), `hair`, `pants`, `size`, `interactive` |

JavaScript: `DepofUI.sound.play('click'|'pop'|'hover'|'tap'|'success'|'error'|'whoosh'|'coin'|'jump')`, `DepofUI.sound.enabled`, `DepofUI.sound.volume`, `DepofUI.animate(el, 'bounce'|'shake'|'pop'|'float'|'spin'|'dance'|'pulse', {loop})`, `DepofUI.confetti({x, y})`, `DepofUI.toast(texto, 'ok'|'bad')`, `personaje.play('dance')`.

Demo: https://depof.lovable.app/depof-ui/v1/test.html

## Novedades: IA, iconos y animaciones naturales

| Etiqueta | Atributos |
| --- | --- |
| `<depof-icon>` | `name` (83 iconos: `DepofUI.icons`), `variant` (glass, glow, soft, line, duo, gradient), `color` (ai, fire, ocean, mint, gold, violet, rose o #hex), `size`, `animate` (pulse, spin, float, beat, wiggle, shine, none) |
| `<depof-ai-orb>` | `state` (idle, listening, thinking, speaking), `size`, `colors`; JS: `orb.setState('speaking')`, `orb.level = 0..1` |
| `<depof-ai-chat>` | `title`, `greeting`, `subtitle`, `placeholder`, `suggestions` (separa con \|), `height`, `theme=light`; JS: `chat.onMessage = async (texto) => 'respuesta'`, `chat.send()`, `chat.stream()`, `chat.addMessage()` |
| `<depof-ai-prompt>` | `placeholder`, `theme=light`; evento `submit` con `e.detail.text` |
| `<depof-ai-thinking>` | `text` |
| `<depof-aurora>` | `colors`, `fixed`, `base`, `intensity` |
| `<depof-counter>` | `to`, `from`, `prefix`, `suffix`, `duration` |
| `<depof-typewriter>` | `words` (separa con \|), `speed` |
| `<depof-marquee>` | `speed`, `gap`, `reverse` |
| `<depof-skeleton>` | `lines`, `height`, `avatar` |
| `<depof-gradient-text>` | `colors` |
| `<depof-navbar>` | `brand`, `icon`, `color`, `theme=light`; enlaces dentro y `slot="actions"` |
| `<depof-feature>` | `icon`, `title`, `color`, `variant`, `theme=light` |

Animaciones para cualquier elemento: `data-dui="fade-up|fade-down|slide-left|slide-right|zoom|blur-in|flip|rise"`, `data-dui-delay="200"`, `data-dui-repeat`, `data-dui-stagger="100"` (en el padre), `data-dui-magnetic="0.3"`, `data-dui-parallax="0.15"`. JS: `DepofUI.icon('brain', {variant:'gradient'})` devuelve el SVG.

Demo de IA: https://depof.lovable.app/depof-ui/v1/ia.html
