// 각 문자 체계를 후지산과 바다의 두 풍경으로 구분한다.
export function scene(wave) {
  const hills = `
    <circle cx="384" cy="99" r="71" fill="var(--sun,#ffb19e)"/>
    <g fill="none" stroke="var(--cloud,#fff5e8)" stroke-width="4" stroke-linecap="round">
      <path d="M196 61h86m-58-9h27m173 49h94m-60-10h40M258 131h69"/>
    </g>
    <path d="M42 260Q192 229 249 194L304 168 358 118 389 117Q442 173 524 191L542 260" fill="var(--peak,#e99b91)"/>
    <path d="m311 161 47-43 31-1 36 33-18-5 3 11-21-12-14-6-8 17-4-12-25 18 5-13Z" fill="var(--snow,#fff6e9)"/>
    <path d="M230 243 343 179 362 158 340 192 296 217 333 205 379 154 354 198 420 176 525 222V260H220" fill="var(--ridge,#dc7f78)" opacity=".7"/>
    <path d="M0 242Q88 214 148 224T302 211Q383 184 429 201L524 178V260H0" fill="var(--hill,#d76763)"/>
    <path d="M0 256Q119 215 233 247T536 206V260H0" fill="var(--valley,#b64546)"/>
    <g fill="var(--trees,#8e3437)">
    ${[0,1,2,3,4,5,6,7].map((n)=>`<path transform="translate(${428+n*14} ${216-n*4}) scale(${0.65+n%3*.22})" d="M0 31V0L-8 14H-4L-13 23H-8L-19 32H19L8 23H13L4 14H8L0 0"/>`).join('')}
    </g>
    <g fill="var(--branch,#c34a4a)">
      <path d="M500 16Q448 28 413 12Q430 24 452 26L423 45Q443 36 485 30L519 34Z"/>
      ${[[426,18,11],[469,35,14],[451,21,8],[410,10,7],[493,50,9],[444,37,6],[496,16,17]].map(([x,y,r])=>`<g transform="translate(${x},${y}) scale(${r/10})"><path d="M0-3C-12-18 12-18 2-3C15-14 21 6 4 1C18 9 2 20 1 4C-4 21-18 8-3 1C-20 4-12-15 0-3" fill="var(--blossom,#f17c79)"/><circle r="2.3"/></g>`).join('')}
    </g>`;
  const sea = `
    <circle cx="388" cy="99" r="71" fill="var(--moon,#fff2c9)"/>
    <g stroke="var(--bird,#426583)" stroke-width="2" fill="none" stroke-linecap="round">
      <path d="M201 69q10-3 17 4 2-9 15-11m2-23q7-1 12 4 4-7 11-7m199 17q9-3 14 4 4-8 12-8"/>
    </g>
    <path d="M0 236 152 222 247 201 344 175 427 188 512 166V260H0" fill="var(--horizon,#99bccb)"/>
    ${[0,1,2].map((n)=>`<g transform="translate(${n*34} ${n*19})">
      <path d="M-95 234Q21 180 116 218T297 202Q361 134 413 172Q428 184 404 183Q392 179 389 192Q463 198 520 139V265H-95" fill="${['var(--wave1,#699bc1)','var(--wave2,#3875a1)','var(--wave3,#245682)'][n]}"/>
      <g fill="none" stroke="var(--foam,#ecf8ff)" stroke-width="2" opacity=".7">
      ${[0,1,2,3].map(k=>`<path transform="translate(0 ${k*6})" d="M-95 234Q21 180 116 218T297 202Q361 134 413 172M423 191Q474 185 520 139"/>`).join('')}
      </g><path d="M337 173q42-29 82-6l8 8-6-1q7 16-11 13l-6-7-7 1-1-7-12 3 3-6-20 3 3-5-22 6" fill="var(--spray,#f9fbf8)"/></g>`).join('')}`;
  return `<svg class="scene" viewBox="0 0 510 260" preserveAspectRatio="none" aria-hidden="true">${wave ? sea : hills}</svg>`;
}
