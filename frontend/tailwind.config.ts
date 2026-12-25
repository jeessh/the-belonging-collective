import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/**
 * Design tokens, from the Figma "Final" page (file 0wXuDItlg03uwYoVqRvDZQ,
 * Components frame 393:6562). `components/ui/*` is built on these; new
 * screens should reach for them rather than raw hex.
 *
 * The first block (`paper` … `pop`) is the pre-redesign palette. It stays
 * until every screen that uses it has been rebuilt — don't use it for new
 * work, and don't repoint it at the new colours, which would restyle those
 * screens by accident.
 */
const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      // Tailwind's own sizes, times the member's text size (Accessibility
      // Tools → Text size; lib/textScale.ts). 1 unless they change it, and
      // the console pins it to 1.
      fontSize: {
      "xs": ["calc(0.75rem * var(--text-scale, 1))", { lineHeight: "calc(1rem * var(--text-scale, 1))" }],
      "sm": ["calc(0.875rem * var(--text-scale, 1))", { lineHeight: "calc(1.25rem * var(--text-scale, 1))" }],
      "base": ["calc(1rem * var(--text-scale, 1))", { lineHeight: "calc(1.5rem * var(--text-scale, 1))" }],
      "lg": ["calc(1.125rem * var(--text-scale, 1))", { lineHeight: "calc(1.75rem * var(--text-scale, 1))" }],
      "xl": ["calc(1.25rem * var(--text-scale, 1))", { lineHeight: "calc(1.75rem * var(--text-scale, 1))" }],
      "2xl": ["calc(1.5rem * var(--text-scale, 1))", { lineHeight: "calc(2rem * var(--text-scale, 1))" }],
      "3xl": ["calc(1.875rem * var(--text-scale, 1))", { lineHeight: "calc(2.25rem * var(--text-scale, 1))" }],
      "4xl": ["calc(2.25rem * var(--text-scale, 1))", { lineHeight: "calc(2.5rem * var(--text-scale, 1))" }],
      "5xl": ["calc(3rem * var(--text-scale, 1))", { lineHeight: "1" }],
      "6xl": ["calc(3.75rem * var(--text-scale, 1))", { lineHeight: "1" }],
      },
      colors: {
        // Legacy — see above.
        paper: "#EEEBF5",
        card: "#FFFFFF",
        ink: "#201B33",
        muted: "#6B6580",
        edge: "#E2DEF0",
        accent: "#5B5BD6",
        // A link's hover colour: KW Hab's blue, darkened to pass WCAG AA on
        // white (6.3:1) and on surface-subtle (5.5:1). The cyan `primary`
        // is a fill colour — as text it fails contrast.
        link: "#006699",
        attend: "#2FA36B",
        pop: "#FF7A4D",

        // Text and icons.
        fg: {
          DEFAULT: "#1A1A1A",
          muted: "#6D6D6D",
          icon: "#2E2E2E",
          "icon-muted": "#838383",
        },
        // Surfaces.
        surface: {
          DEFAULT: "#FFFFFF",
          subtle: "#F1F1F1",
        },
        // Hairlines. `card` is the 2px card outline; `active` the toggle's.
        line: {
          DEFAULT: "#BABABA",
          active: "#CBCBCB",
          card: "#DCDCDC",
        },
        // The cyan. Buttons are `primary` fill + `primary-border`; the view
        // toggle's selected segment is the paler `soft`; `strong` is the solid
        // fill (the guest toast's CTA) and `active` the option toggle's thumb.
        primary: {
          DEFAULT: "#94EAFF",
          // The primary button's resting fill: a lighter cyan, so it leads
          // without weighing on the page (DEFAULT is its hover).
          light: "#CCF5FF",
          border: "#00CDFF",
          soft: "#E5FAFF",
          strong: "#38D0F5",
          active: "#6FDAF4",
        },
        // Tag pills, fill + text per kind. Paired so the text always sits on
        // its own fill; never mix a `-bg` with another kind's `-fg`.
        tag: {
          "free-bg": "#D0F9B9",
          // The Free tag itself: dark green, white text (6.7:1), so it holds up
          // over any photo. free-bg stays the light fill for banners and pills.
          "free-solid": "#256A0E",
          "free-fg": "#265B08",
          "paid-bg": "#C7DAFF",
          "paid-fg": "#004BDE",
          "dropin-bg": "#FFEAA9",
          "dropin-fg": "#6E5400",
          "signup-bg": "#FFE5F8",
          "signup-fg": "#7D005B",
          "inperson-bg": "#F5E1FF",
          "inperson-fg": "#610591",
          "virtual-bg": "#FFDFE3",
          "virtual-fg": "#7F000E",
          // Special access — neutral, so it reads as a notice, not a topic.
          "access-bg": "#E4E4E4",
          "access-fg": "#333333",
        },
        // Toast borders; the info / alert fills reuse tag/primary tokens (see
        // ui/Toast). Success has its own softer pair — a muted green rather
        // than the Free tag's bright one.
        toast: {
          success: "#5E8A4C",
          "success-bg": "#EAF3E4",
          info: "#00CDFF",
          alert: "#FD9BA6",
        },
        // The one red. The "Yes, delete" fill, its hover and its edge (also a
        // destructive dialog's edge); `fg` is the readable red for error
        // text, since the pink border fails contrast as type. Kept to
        // destructive actions and errors, so red always means "careful".
        // Softened: a pale blush fill and a lighter edge (was #FFD0D5 /
        // #FFBFC6 / #FD9BA6), so a red button reads as "careful" without
        // shouting; `fg` is unchanged so the text still passes contrast.
        danger: {
          DEFAULT: "#FFECEE",
          hover: "#FFDCE0",
          border: "#FBBAC2",
          fg: "#7F000E",
        },
      },
      // One corner everywhere: 8px. The named radii and Tailwind's own sizes
      // all resolve to it, so a stray `rounded-xl` can't bring back a
      // second shape. `rounded-full` stays round (avatars, the round tool
      // buttons, badges and pills).
      borderRadius: {
        DEFAULT: "8px",
        sm: "8px",
        md: "8px",
        lg: "8px",
        xl: "8px",
        "2xl": "8px",
        "3xl": "8px",
        control: "8px", // buttons, tags, inputs, images
        field: "8px", // the floating-label text field
        card: "8px", // cards, modals
      },
      fontFamily: {
        sans: ["var(--font-body)"],
        display: ["var(--font-display)"],
        body: ["var(--font-body)"],
      },
      boxShadow: {
        card: "0 24px 60px -20px rgba(32,27,51,0.35)",
        lift: "0 40px 90px -24px rgba(32,27,51,0.5)",
        toast:
          "0 16px 17px rgba(0,0,0,0.10), 0 62px 31px rgba(0,0,0,0.09), 0 141px 42px rgba(0,0,0,0.05)",
      },
    },
  },
  plugins: [
    // Container-query variants, for layouts that depend on the width they
    // are given rather than the viewport's: an `EventSummary` row sits in the
    // feed's full column, a two-up grid and a print page, and the saved list
    // shares the screen with a sidebar that is a panel, a rail or a bar. The
    // element measured carries `[container-type:inline-size]`.
    plugin(({ addVariant }) => {
      addVariant("cq-sm", "@container (min-width: 26rem)");
      addVariant("cq-md", "@container (min-width: 35rem)");
      addVariant("cq-lg", "@container (min-width: 40rem)");
      addVariant("cq-xl", "@container (min-width: 52rem)");
      // The feed card's own width where the picture can sit beside the text
      // (736px: the text column is then about 400px, enough for a date).
      addVariant("cq-wide", "@container (min-width: 46rem)");
    }),
    // `short:` — a desktop window too short for the design's 1440x982 frame
    // (a laptop at 100% zoom shows ~760-800px). The card view tightens here so
    // it still fits one screen; taller windows get the frame's exact sizes.
    // Tailwind sorts screen variants (`lg:`) after custom ones, so every
    // `short:` class that overrides an `lg:` one carries `!`. (Not a raw
    // screen: that would switch off every `max-sm:` class.)
    plugin(({ addVariant }) => {
      addVariant("short", "@media (min-width: 1024px) and (max-height: 900px)");
    }),

  ],
};

export default config;
