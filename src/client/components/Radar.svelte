<script lang="ts">
  const signals = [
    [-76, 42],
    [-34, -80],
    [72, -46],
    [-60, -18],
    [72, 42],
    [-14, 76],
    [24, -43],
    [0, 0],
  ]
</script>

<div class="radar" aria-hidden="true">
  <svg viewBox="0 0 300 300" fill="none">
    <g stroke="#72dec0" stroke-width="1" opacity=".77">
      {#each Array(120) as _, i}
        <path
          d={'M150 26v' + (i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3)}
          opacity={i % 5 === 0 ? 0.82 : 0.46}
          transform={'rotate(' + 3 * i + ' 150 150)'}
        />
      {/each}
    </g>
    <g stroke="#6bdfbf" stroke-width="1" opacity=".43">
      {#each [115, 85, 55, 26] as r}<circle cx="150" cy="150" {r} />{/each}
      <path d="M18 150h264M150 18v264" />
      <path d="M69 69l162 162M69 231 231 69" opacity=".55" stroke-dasharray="3 4" />
    </g>
    <g font-size="12" font-family="Plex,monospace" fill="#8acca9" text-anchor="middle">
      <text x="150" y="16">N</text><text x="150" y="294">S</text>
      <text x="9" y="155">W</text><text x="291" y="155">E</text>
    </g>
    {#each signals as [x, y], i}
      <g
        class="blip"
        transform={'translate(' + (x + 150) + ' ' + (y + 150) + ')'}
        style:animation-delay={-i * 0.6 + 's'}
        fill={i === 7 ? '#ffac51' : '#86ffdc'}
      >
        <circle r="12" opacity=".08" /><circle r="7" opacity=".17" /><circle r={i === 7 ? 5 : 3.3} />
      </g>
    {/each}
    <path d="M139 137h-4v6m26-6h4v6m-30 14v6h4m22 0h4v-6" stroke="#ffaf59" stroke-width="2" />
  </svg>
</div>
