import { careerOf } from '../../shared/crew/commanderCareer.ts';
import { noTitle, titleOf } from '../../shared/crew/titles.ts';

/** The city, the vessel and the field read the same career and earned titles from accounts. */
export function levelOf(haul: unknown): number {
  const saved = haul as { readonly bank?: { readonly credits?: unknown } } | null | undefined;
  return careerOf(Number(saved?.bank?.credits ?? 0)).level;
}

export function earnedTitle(choice: unknown, earned: unknown): number {
  return typeof choice === 'number' && Array.isArray(earned) && earned.includes(choice) ? choice : noTitle;
}

/** Match Social with the public username from sign-in. Never expose an internal account ID or the whole file. */
export function badgeOf(file: Record<string, unknown>, username: string | null | undefined) {
  const title = titleOf(earnedTitle(file.title, file.titles));
  return { level: levelOf(file.haul), ...(title && { title: title.name }), ...(username && { account: username }) };
}
