const paths = {
  search: "M20.5 20.5l-5.8-5.8M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z",
  heart:
    "M20.8 5.9a5.35 5.35 0 0 0-7.55 0L12 7.15 10.75 5.9A5.34 5.34 0 0 0 3.2 13.45L12 22l8.8-8.55a5.34 5.34 0 0 0 0-7.55Z",
  bag: "M4 7h16l1 14H3L4 7Zm4 2V6a4 4 0 0 1 8 0v3",
  arrow: "M3 12h17M13 5l7 7-7 7",
  up: "M12 20V4m-7 7 7-7 7 7",
  chat: "M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.4-5A9 9 0 1 1 21 11.5ZM8 10h8m-8 4h5",
  compare: "M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4",
  parcel: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5",
  back: "M21 12H4m7-7-7 7 7 7",
  plus: "M5 12h14M12 5v14",
  minus: "M5 12h14",
  check: "m4 12 5 5L20 6",
  close: "M5 5l14 14M19 5 5 19",
  menu: "M2.5 6h19M2.5 12h19M2.5 18h13",
  down: "m5 9 7 7 7-7",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1",
  globe:
    "M22 12a10 10 0 1 0-20 0 10 10 0 0 0 20 0ZM2 12h20M12 2c-5.4 4.5-5.4 15.5 0 20 5.4-4.5 5.4-15.5 0-20Z",
  copy: "M8 8h13v13H8zM15 5V3H3v12h2",
  send: "M21 11.6a9.3 9.3 0 0 1-9.5 9.4 10 10 0 0 1-4.4-1L2 21.5 3.5 16A9.6 9.6 0 0 1 12 2a9.5 9.5 0 0 1 9 9.6Z M8 7c-1 0-1.6 1.5-1.1 3.2a11 11 0 0 0 6.9 6.5c1.6.4 3.2-.5 3.2-1.6l-3-1.7-1.3 1a9 9 0 0 1-3.1-3.1L10.7 10 9 7Z",
  print: "M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17.5 11.5h.1",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  expand: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  edit: "m4 16 13-13 4 4-13 13-5 1z M14 6l4 4",
  download: "m6 11 6 6 6-6m-6 6V2M3 16v5h18v-5",
  share: "M12 16V3M7 8l5-5 5 5M6 11H3v10h18V11h-3",
  refresh: "M3 11a9 9 0 1 1 2.5 7M3 4v7h7",
  eye: "M2 12q10-16 20 0-10 16-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  roll: "M8 19a6 6 0 1 1 0-12 6 6 0 0 1 0 12Zm0 0 10-3a6 6 0 1 0-4-11L6 7.4M8 15a2 2 0 1 0 0-4 2 2 0 1 0 0 4Z",
  ruler: "M3 6h18v12H3zM7 6v6m5-6v4m5-4v6",
}
export type IconName = keyof typeof paths
export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      class={"icon icon-" + name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.7"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  )
}

export function Blossom({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 60 60"
      fill="currentColor"
      aria-hidden="true"
      class="blossom"
    >
      {[0, 72, 144, 216, 288].map((a) => (
        <path
          transform={"rotate(" + a + " 30 30)"}
          fill-rule="evenodd"
          d="M27.8 27.5C20.8 20 17.7 10.6 22 5c4.2-5.2 12-5.2 16.1 0 4.6 6-.6 15.8-6.2 22.5L30 20c3.1-5.3 4-11.4 0-13.2-4 1.8-3.1 7.9 0 13.2z"
        />
      ))}
      <circle cx="30" cy="30" r="3" />
    </svg>
  )
}
