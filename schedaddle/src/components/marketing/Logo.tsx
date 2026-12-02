import Image from "next/image";

/**
 * Brand lockup (Figma node 339:2). Mark is 30px, gap 9px, wordmark 20px/28.
 * The event page header (Figma 581:4) uses a 28px mark with an 18px wordmark.
 */
export default function Logo({
  size = 20,
  markSize = 30,
}: {
  size?: number;
  markSize?: number;
}) {
  return (
    <span className="flex items-center gap-[9px]">
      <Image
        src="/figma/logo-mark.png"
        alt=""
        width={markSize}
        height={markSize}
        className="rounded-[7px] object-contain"
        style={{ width: markSize, height: markSize }}
      />
      <span
        className="font-semibold tracking-[-0.3px] text-[#2a7047]"
        style={{ fontSize: size, lineHeight: "28px" }}
      >
        Schedaddle
      </span>
    </span>
  );
}
