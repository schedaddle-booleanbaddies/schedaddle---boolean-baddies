import Image from "next/image";

/** Brand lockup (Figma node 339:2). Mark is 30px, gap 9px, wordmark 20px/28. */
export default function Logo({ size = 20 }: { size?: number }) {
  return (
    <span className="flex items-center gap-[9px]">
      <Image
        src="/figma/logo-mark.png"
        alt=""
        width={30}
        height={30}
        className="size-[30px] rounded-[7px] object-contain"
      />
      <span
        className="font-semibold tracking-[-0.3px] text-[#2f7d4f]"
        style={{ fontSize: size, lineHeight: "28px" }}
      >
        Schedaddle
      </span>
    </span>
  );
}
