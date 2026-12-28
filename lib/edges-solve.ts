import { describeAll, search, searchFraming, type Found, type FoundFraming, type FramingJob } from '@/lib/edges';
import type { Framing, Gray } from '@/lib/framing';
import { describePoses, scorePoses, type DescribeJob, type ScoreJob } from '@/lib/poses';
import { locateStill, type StillMatch } from '@/lib/still';

/** Contours de ces images, comparés à ceux de l'autre vidéo (« against ») ou à un dessin fixe (« still »). */
export interface SearchJob { images: Gray[]; framing: Framing; ratio: number; against?: Float32Array[]; still?: Gray }
export interface SearchAnswer { features: Float32Array[]; found?: Found | undefined; located?: StillMatch | null | undefined }

export type Job = SearchJob | FramingJob | DescribeJob | ScoreJob;
export type Answer<J extends Job = Job> = J extends DescribeJob ? Float32Array[] : J extends ScoreJob ? Float32Array : J extends FramingJob ? FoundFraming : SearchAnswer;

export function solve(job: Job): Answer {
    if (!('kind' in job)) return searchEdges(job);
    if (job.kind === 'framing') return searchFraming(job);
    return job.kind === 'score' ? scorePoses(job) : describePoses(job);
}

function searchEdges({ images, framing, ratio, against, still }: SearchJob): SearchAnswer {
    const features = describeAll(images, framing, ratio);
    return { features, found: against && search(against, features), located: still && locateStill(images, features, still, ratio) };
}
