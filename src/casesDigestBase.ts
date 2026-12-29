import type { Frame } from './casesTypes'

type Extra = Partial<
  Pick<Frame, 'history' | 'kg' | 'meds' | 'allergy' | 'social' | 'past' | 'detail' | 'time'>
> & {
  consult?: string[]
  region?: Partial<Record<'CT' | 'MRI' | 'X線' | 'エコー', string[]>>
}

/**
 * 救急症例の編集用。初期情報と追加問診、実施後に判明する所見を別々に入力する。
 * 部位は結果のある検査だけに付与。担当科はこの架空施設での連絡先候補。
 */
export function section(specialties: string[], area: string[], examLabel: string) {
  return (
    dx: string,
    chief: string,
    profile: Frame['profile'],
    v: Frame['v'],
    story: string,
    course: string,
    symptoms: string,
    ask: Record<string, string>,
    exam: string,
    focused: string,
    labs: Record<string, number>,
    result: Record<string, string>,
    effects: string[],
    review: string,
    extras: Extra = {},
  ): Frame => {
    const { consult = specialties, region = {}, detail = {}, ...more } = extras
    const sites: Extra['region'] = {}
    for (const key of ['CT', 'MRI', 'X線', 'エコー'] as const) {
      if (result[key]) sites[key] = region[key] ?? area
    }
    const answer = {
      dx,
      chief,
      profile,
      v,
      story,
      course,
      symptoms,
      ask,
      exam,
      detail: { [examLabel]: focused, ...detail },
      labs,
      result,
      effects,
      review,
      consult,
      region: sites,
      ...more,
    }
    return answer
  }
}
