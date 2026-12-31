/** The Belonging Collective's logo: the blue mark (public/tbc-mark.png)
 *  and the name as real text beside it — so the name can be sized, and stays
 *  sharp. (Emails and printouts use the one-image logo, tbc-logo.png.) */
export function Brand() {
  return (
    <span className="inline-flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/tbc-mark.png" alt="" width={68} height={68} className="size-9 shrink-0 sm:size-10" />
      {/* The logo's typeface, Helvetica Neue (Helvetica / Arial where it isn't installed). */}
      <span
        className="brand-name whitespace-nowrap text-xl font-medium leading-tight text-fg sm:text-2xl"
        style={{ fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif' }}
      >
        The Belonging Collective
      </span>
    </span>
  );
}
