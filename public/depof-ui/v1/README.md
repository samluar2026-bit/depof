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
