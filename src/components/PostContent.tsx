import { useI18n } from '../i18n';
import { memo } from "react";
import { parseBBCode } from "../utils/bbcodeParser";

export default memo(function PostContent({ content, onImageClick }: {
  content: string;
  onImageClick: (url: string) => void;
}) {
  const { t } = useI18n();
  try {
    return <>{parseBBCode(content, onImageClick, t)}</>;
  } catch (error) {
    console.error("Parse BBCode error:", error);
    return <div className="text-red-500 text-xs italic">{t('内容解析失败')}</div>;
  }
});
