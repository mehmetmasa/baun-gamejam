// Small, self-contained prints for the camp route. Coordinates are in the same 96 × 88 frame.
const shadow = `<g stroke="none" fill="var(--muted)">
  <path opacity=".19" d="M8 74q12-6 28-5l-4-2q31-2 49 4l-3 1 11 3-17 1 4 2-47 1 3-2-26 1 8-3Z"/>
  <path opacity=".29" d="M18 74q32-6 62 0l-24 2-6-1-21 1 5-2Z"/>
</g>`

const star = `<path fill="var(--sun)" d="m0-10 3.2 6.6 7.4 1.2-5.3 5.1L6.5 10 0 6.3-6.9 10l1.5-7.3-5.2-5 7.4-1.1Z"/>`

const prints = {
  apply: `
    <path d="M14 16 65 11l5 60-50 4Z" fill="var(--sun)"/>
    <g transform="rotate(-10 41 41)">
      <path d="M18 8q18 1 35-.4L65 20l-.7 51-47 1Q19 37 18 8Z" fill="var(--card)"/>
      <path d="M19 11h3l-1 57 42-2v4l-45 1Z" stroke="none" fill="var(--ink-pale)"/>
      <path d="M53 8v13l12-1" fill="var(--ink-light)"/>
      <path d="m25 17 20-1-.8 7-20 .2Z" fill="var(--sun)" stroke="none"/>
      <path d="m26 20 17-.7m-6 13 20-.6m-20 5 12-.2m-12 9 18-.6m-18 5 11-.1m-11 9 14-.5" stroke-width="1.8"/>
      <path d="m24 30 8 .1v8.2l-8-.1Zm0 13 8 .3-.3 8-7.7-.1Zm0 13h8l-.4 8H24Z" stroke-width="1.6"/>
      <path d="m25 32 3 3 6-7m-9 17 3 3 6-7" stroke="var(--ink)" stroke-width="2.8"/>
    </g>
    <g transform="translate(48 67) rotate(34)">
      <path d="m-5.6-13 .1-44q5.2-4.1 11 .1L6-12 .2.6Z" fill="var(--sun)"/>
      <path d="M1-49h4v37l-4 4Z" fill="var(--sun-shadow)" stroke="none"/>
      <path d="M-5.5-50v-7q5-4 11 .1v7Z" fill="var(--sun)"/>
      <path d="M-6-50H6v5H-6Z" fill="var(--ink-light)" stroke-width="1.8"/>
      <path d="m-5.6-13 3.7 2 3.3-2 4.6 1L0 1Z" fill="var(--highlight)" stroke-width="1.7"/>
      <path d="M-2-4h4L0 1Z" fill="var(--ink)"/>
      <path d="M-2-40v22" stroke="var(--card)" stroke-width="1.5"/>
    </g>
    <path d="M11 40 4 38m8 7-5 2m64-32 4-6m-9 3-.8-5" stroke="var(--sun)" stroke-width="2.6"/>`,
  invite: `
    <g transform="rotate(6 47 44)">
      <path d="M11 32 44 6q3-2 6 0l34 26-35 31Z" fill="var(--ink-shadow)"/>
      <path d="m11 32 73-.1-.6 38-71 1Z" fill="var(--ink)"/>
      <g transform="rotate(-9 47 35)">
        <path d="m21 14 51-.7-1 47-49-.2Z" fill="var(--card)"/>
        <path d="m23 15 47-.6-1 3-46 1Z" fill="var(--sun)" stroke="none"/>
        <g transform="translate(47 30) scale(.83)">${star}</g>
        <path d="m32 43 30-.7m-25 5.1 20-.3" stroke-width="1.8"/>
      </g>
      <path d="M11 32q23 12 37 24l36-24-1 38-71 1Z" fill="var(--ink-light)"/>
      <path d="m12 70 35-20 36 20Z" fill="var(--ink-pale)"/>
      <path d="m13 69 67-4 2.5 4-69 1Z" fill="var(--ink-shadow)" stroke="none"/>
      <path d="M54 54q1-5-5-8-7-2-10 6t7 10q8 0 8-8Z" fill="var(--ink)"/>
      <path d="m43 52 3 4 5-6" stroke="var(--card)" stroke-width="2"/>
      <path d="m16 45 4 3m-4 2 5 3m-5 1 3 2" stroke="var(--muted)" stroke-width="1.4"/>
    </g>
    <path d="m8 18 5 3m1-11 4 6m60 7 6-5m-2 10 7-1" stroke="var(--sun)" stroke-width="2.6"/>`,
  learn: `
    <g transform="rotate(-5 46 44)">
      <path d="m16 58 1-37q0-5 5-5l48-.4q5 0 5 5L74 58Z" fill="var(--ink-shadow)"/>
      <path d="m22 22 47-.6.2 31-48 .3Z" fill="var(--ink)" stroke-width="1.9"/>
      <path d="M28 24h18L23 45V31Z" fill="var(--muted)" stroke="none"/>
      <path d="m37 31-8 7 8 6m16-13 8 7-8 6" stroke="var(--card)" stroke-width="3.3"/>
      <path d="m48 28-6 19" stroke="var(--sun)" stroke-width="3.3"/>
      <path d="m16 58 58-.7 9 11c0 3-1 5-5 5H13q-4 0-5-4Z" fill="var(--ink-shadow)"/>
      <path d="m16 58 58-.7 9 11-75 .7Z" fill="var(--ink-pale)"/>
      <path d="m21 61 47-.1M18 64l13 .2m24-.2 16-.1" stroke="var(--muted)" stroke-width="1.6"/>
      <path d="M36 64h16l2 4-20 .1Z" stroke-width="1.4" fill="var(--highlight)"/>
    </g>
    <g transform="translate(59 73) rotate(22)">
      <path d="M0 1Q-4-4-4-43l9-.1Q3-6 0 1Z" fill="var(--sun)"/>
      <path d="M-4-44Q-11-55 2-66q-1 6 4 10t-1 12Z" fill="var(--sun)"/>
      <path d="M-7-50q5-4 8 0t7-3l-2 10H-5Z" fill="var(--ink)" stroke-width="1.6"/>
      <path d="M-5-44H6L4-34h-8Z" fill="var(--ink-pale)"/>
      <path d="m-3-39 6-.4" stroke-width="1.5"/>
    </g>
    <path d="m13 18-6-3m11-2-4-6m11 4-.5-5" stroke="var(--sun)" stroke-width="2.8"/>`,
  jam: `
    <path d="M44 36Q31 20 54 18c15-1 7-17-1-10-6 6 6 12 19 3" stroke-width="3"/>
    <path d="m11 35-6-1m9-6-7-6m14 2-3-8m59 4 5-5m0 12 8-1" stroke="var(--sun)" stroke-width="3.2"/>
    <g transform="rotate(-9 48 52)">
      <path d="M18 37v-6q1-5 17-3l3 5m23-2q2-6 14-4l4 6" fill="var(--sun-shadow)"/>
      <path d="M13 44q4-14 16-14l39 1q14 1 16 17l3 18c1 10-10 15-17 8L59 63l-22 .2-11 11Q12 84 9 68Z" fill="var(--muted)"/>
      <path d="M12 43q3-14 17-14l38 1q13 1 16 15l3 19q-1 12-14 6L60 57H36L23 70q-14 6-14-6Z" fill="var(--ink-light)"/>
      <path d="M16 43q2-9 11-10l26 .2M15 48l-1 5" stroke="var(--highlight)" stroke-width="2.3"/>
      <path d="M25 36h7v7h7v7h-7v7h-7v-7h-7v-7h7Z" fill="var(--ink)"/>
      <path d="m43 51 3-2m4 2 3-2" stroke-width="2.7"/>
      <circle cx="63" cy="48" r="5.2" fill="var(--sun)"/>
      <circle cx="74" cy="41" r="5.2" fill="var(--ink)"/>
      <path d="M62 46.5h1.7M73 39.5h1.7" stroke="var(--card)" stroke-width="1.7"/>
      <path d="m69 60 3-2m0 5 3-2m0 5 3-2m-63 2 3-2" stroke="var(--muted)" stroke-width="1.6"/>
    </g>`,
  final: `
    <g transform="rotate(5 48 43)">
      <path d="M30 19H13Q12 43 39 45m26-26 17-1Q84 39 57 45" stroke-width="8"/>
      <path d="M30 19H13Q12 43 39 45m26-26 17-1Q84 39 57 45" stroke="var(--sun-shadow)" stroke-width="4"/>
      <path d="M44 46q1 14-8 17l24-.2q-10-4-8-17Z" fill="var(--sun-shadow)"/>
      <path d="m27 14 42-1q-3 35-21 37-19-1-21-36Z" fill="var(--sun)"/>
      <path d="M60 16q0 26-16 32 17 2 23-32Z" fill="var(--sun-shadow)" stroke="none"/>
      <path d="M33 21q0 9 4 14" stroke="var(--highlight)" stroke-width="3.4"/>
      <path d="m25 10 46-.6L70 16l-44 .5Z" fill="var(--highlight)"/>
      <g transform="translate(48 31) scale(.89)">${star}</g>
      <path d="m36 60 23-.6 3 6-29 1Z" fill="var(--sun)"/>
      <path d="M30 65.5 65 65l3 9-41 1Z" fill="var(--ink)"/>
      <path d="m38 67.7 19-.2.5 5-20 .2Z" fill="var(--sun)" stroke-width="1.3"/>
    </g>
    <path d="M26 69Q14 65 9 52m60 18q13-4 17-19" stroke="var(--ink)"/>
    <path d="M16 63Q8 56 5 61q3 5 11 2Zm3 1q-6-2-2-12 6 6 2 12Zm7 5q-7-6-2-12 5 3 2 12Zm-3 0q-10-5-13 1 8 4 13-1Zm55-4q7-8 13-5-3 6-13 5Zm-2 0q-4-6 3-12 2 7-3 12Zm-7 5q-3-9 1-12 5 7-1 12Zm4-1q9-4 13 1-6 4-13-1Z" fill="var(--muted)" stroke-width="1.5"/>
    <path d="m10 9 4 3m9-8 1 4m54 2 5-4M7 39l-2 4m79-1 5 3" stroke="var(--sun)" stroke-width="3"/>
    <path d="m19 43 4 3m49 0 3-3" stroke="var(--sun-shadow)" stroke-width="3"/>`
}

export function campSketch(id) {
  if (!Object.hasOwn(prints, id)) return ''
  return `<svg viewBox="0 0 96 88" aria-hidden="true" focusable="false" fill="none" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${shadow}${prints[id]}</svg>`
}
