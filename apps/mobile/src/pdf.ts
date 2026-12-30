// 手机端生成 PDF：全部在本机完成，不上传。
// iOS：生成文件后弹出系统面板，点「存储到“文件”」即保存；也可直接打印。
// Android：存为 PDF 走系统打印界面（目标选「另存为 PDF」），另可把 PDF 文件分享出去。
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';

const DIR = (FileSystem.cacheDirectory || '') + 'pdf/';
// iOS 不认 CSS 的 @page，页边距要用参数传（单位：点，72 点 = 1 英寸）；A4 = 595 × 842
const MARGINS = { top: 40, bottom: 40, left: 34, right: 34 };
const A4 = { width: 595, height: 842 };
export const isIOS = Platform.OS === 'ios';

/** 生成 PDF 文件并改成看得懂的文件名，返回文件地址 */
async function pdfFile(html: string, name: string) {
  const { uri } = await Print.printToFileAsync({ html, ...A4, margins: MARGINS });
  try {
    // 只留最近一份：里面可能有出生信息
    await FileSystem.deleteAsync(DIR, { idempotent: true });
    await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
    const to = DIR + encodeURIComponent(name);
    await FileSystem.moveAsync({ from: uri, to });
    return to;
  } catch { return uri; } // 改名失败不影响保存
}

export async function sharePdf(html: string, name: string, title: string) {
  if (!(await Sharing.isAvailableAsync())) return printPdf(html);
  await Sharing.shareAsync(await pdfFile(html, name), { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
}

export async function printPdf(html: string) {
  try { await Print.printAsync({ html, ...A4, margins: MARGINS }); } catch (e) {
    // iOS 上用户点「取消」也会抛错，不算故障
    if (!/did not complete|incomplete|cancel/i.test(`${(e as any)?.code || ''} ${(e as Error)?.message || ''}`)) throw e;
  }
}
