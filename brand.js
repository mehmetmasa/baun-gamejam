export const boat = `          <svg viewBox="0 0 64 58" fill="currentColor" aria-hidden="true">
            <path d="M9 33 30 3v29Zm26 0V8l20 25H35ZM2 37h60L50 48h-8l-6-3h-6l-7 3h-9Z"/>
            <path d="M6 51q5 5 13 1t13 0 13 0 13 0" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
            <path fill="#0b5080" d="M21 20h4v4h4v4h-4v4h-4v-4h-4v-4h4z"/><g fill="#0b5080"><circle cx="40" cy="23" r="2.35"/><circle cx="46" cy="28" r="2.35"/></g>
          </svg>`;

// Apply the same title and illustration rules to the cover and its editor.
export function coverLayout(title,place,{cover,layout}){
  const words=title.trim().split(/\s+/)
  const longest=Math.max(...words.map(word=>word.length))
  const extended=words.length!==2||longest>8||place.length>31
  const compact=layout==='compact'||cover!=='ada'||extended
  const scale=extended?1:Math.min(1,5/longest,9/words.join('').length)
  return {extended,compact,scale}
}
