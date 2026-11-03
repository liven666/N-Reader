import { useState } from "react";
import type { Board } from "../services/ngaApi";
import { normalizeNgaImageUrl } from "../utils/ngaImage";

export function getBoardIconUrl(id: string) {
  return /^[t]?[-]?\d+$/.test(id)
    ? `https://img4.nga.cn/ngabbs/nga_classic/f/app/${id.replace(/^t/, '')}.png`
    : "";
}

export default function BoardIcon({ board, className = "w-9 h-9" }: { board: Board; className?: string }) {
  const src = board.icon && /^(?:https?:|\/\/)/.test(board.icon) ? normalizeNgaImageUrl(board.icon) : getBoardIconUrl(board.id);
  const [failedSources, setFailedSources] = useState<string[]>([]);
  const alternate = src ? `https://img4.nga.cn/proxy/cache_attach/ficon/${board.id}u.png` : '';
  const imageSrc = [src, alternate].find(url => url && !failedSources.includes(url));
  const fallback = board.icon && !/^(?:https?:|\/\/)|📌/.test(board.icon) ? board.icon : board.name.trim().slice(0, 1);

  return (
    <span className={`${className} shrink-0 inline-flex items-center justify-center overflow-hidden rounded-md bg-[#FFFDF5] dark:bg-zinc-800 text-lg text-amber-700 dark:text-amber-300`} aria-hidden="true">
      {imageSrc ? (
        <img key={imageSrc} src={imageSrc} alt="" className="w-full h-full object-contain" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailedSources(previous => [...previous, imageSrc])} />
      ) : fallback}
    </span>
  );
}
