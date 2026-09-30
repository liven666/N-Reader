import { memo } from "react";
import { parseBBCode } from "../utils/bbcodeParser";

export default memo(function PostContent({ content, onImageClick }: {
  content: string;
  onImageClick: (url: string) => void;
}) {
  try {
    return <>{parseBBCode(content, onImageClick)}</>;
  } catch (error) {
    console.error("Parse BBCode error:", error);
    return <div className="text-red-500 text-xs italic">内容解析失败</div>;
  }
});
