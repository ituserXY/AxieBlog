<template>
  <svg class="landscape" viewBox="0 0 800 310" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2="0.25" y2="1">
        <stop stop-color="#bdd7cc" />
        <stop offset="0.7" stop-color="#f7eacb" />
      </linearGradient>
      <linearGradient id="mist">
        <stop offset=".12" stop-color="var(--mist)" />
        <stop offset=".66" stop-color="var(--mist)" stop-opacity="0" />
      </linearGradient>
      <path id="pine" d="M0 0l-5 14 3-1-7 13 5-2-9 16 10-3v7h6v-7l10 3-9-16 5 2-7-13 3 1z" />
      <g id="grove">
        <use href="#pine" transform="translate(0 8) scale(.9)" />
        <use href="#pine" transform="translate(17 -6) scale(1.2)" />
        <use href="#pine" transform="translate(36 15) scale(.7)" />
        <use href="#pine" transform="translate(49 3)" />
      </g>
    </defs>
    <path fill="url(#sky)" d="M0 0h800v310H0z" />
    <circle cx="567" cy="100" r="49" fill="#f2ad70" />
    <path fill="#fbf1d7" opacity=".7" d="M425 89q100-6 171 0zm19 22q170-10 243 0zM572 71q113-10 205 0z" />
    <path
      fill="#9fbdae"
      d="M0 195L110 137 201 151 287 129 329 138 422 96 488 128 510 123 594 157 725 91 749 100 800 79V310H0Z"
    />
    <path
      fill="#74a397"
      d="M0 130L84 105 157 114 226 95 321 134 353 132 408 151 472 184 551 147 568 152 683 120 721 131 800 98V310H0Z"
    />
    <path fill="#477e73" d="M0 155Q195 112 365 184T800 131V310H0Z" />
    <path fill="#b0cec0" d="M0 213H800V310H0Z" />
    <path fill="#e9dbb5" d="M481 216h170l-92 5 49 2-127 4 92 4-85 6 132 4-194 9 126-12-89-3 77-7z" />
    <path fill="#275c52" d="M0 168Q180 130 450 230L0 251ZM800 148L722 178 700 176 577 225 800 236Z" />
    <g fill="#275c52">
      <use href="#grove" transform="translate(696 158) scale(.6)" />
      <use href="#grove" transform="translate(731 134) scale(.9)" />
      <use href="#grove" transform="translate(655 179) scale(.43)" />
    </g>
    <path fill="#153f38" d="M0 243Q120 193 284 232T690 310H0ZM489 310Q733 255 800 193V310Z" />
    <g fill="#153f38">
      <use href="#grove" transform="translate(725 136) scale(2.4)" />
      <use href="#grove" transform="translate(680 218) scale(1.1)" />
      <use href="#grove" transform="translate(642 240) scale(.8)" />
      <use href="#grove" transform="translate(585 264) scale(.6)" />
    </g>
    <path
      stroke="#26483f"
      fill="none"
      stroke-width="2"
      d="M424 67q9 0 13 6 2-6 11-8m12-12q6 0 9 4 1-4 7-5m-91 8q5 0 8 4 3-4 8-4"
    />
    <path fill="url(#mist)" d="M0 0h800v310H0z" />
  </svg>
</template>
