// Portraits shown on Browse trees: projectId → personId → image URL.
// Sources, dates and licences are listed in assets/portraits/CREDITS.md.
// Most Tang portraits are later (Ming/Qing) imaginings, not likenesses.

import suiWen from '../../assets/portraits/sui-wen.webp'
import suiYang from '../../assets/portraits/sui-yang.webp'
import tangLidan from '../../assets/portraits/tang-lidan.webp'
import tangLixian2 from '../../assets/portraits/tang-lixian2.webp'
import tangLiyuan from '../../assets/portraits/tang-liyuan.webp'
import tangLongji from '../../assets/portraits/tang-longji.webp'
import tangShangguan from '../../assets/portraits/tang-shangguan.webp'
import tangShimin from '../../assets/portraits/tang-shimin.webp'
import tangWeihou from '../../assets/portraits/tang-weihou.webp'
import tangWuzetian from '../../assets/portraits/tang-wuzetian.webp'
import tangYang from '../../assets/portraits/tang-yang.webp'

export const PORTRAITS: Record<string, Record<string, string>> = {
  tang: {
    liyuan: tangLiyuan,
    shimin: tangShimin,
    wuzetian: tangWuzetian,
    lixian2: tangLixian2,
    lidan: tangLidan,
    longji: tangLongji,
    yang: tangYang,
    shangguan: tangShangguan,
    weihou: tangWeihou
  },
  sui: {
    yangjian: suiWen,
    yangguang: suiYang
  }
}

/** The portrait for one person of a Browse project, if we have one. */
export function portraitOf(projectId: string, personId: string): string | null {
  return PORTRAITS[projectId]?.[personId] ?? null
}
