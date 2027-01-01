import { AUTO_RUNS_PER_DAY } from '@cw/domain';

/** Why the team is idle, in plain words. Shared by Home and Team. */
export function holdMessage(hold: string | null | undefined): string {
  switch (hold) {
    case 'paused': return 'The team is paused. Waiting work starts again when you resume.';
    case 'no_venture': return 'Nobody is working right now. Once you have a venture, the team works on it by itself. You can still give a worker an assignment.';
    case 'no_team': return 'Nobody is hired yet. Hire a worker and the team starts working by itself.';
    case 'waiting': return 'The team is waiting on you before it moves on.';
    case 'stuck': return 'The last piece of work ran into a problem, so the team stopped. Check the Work log on Team and retry it, or give a worker an assignment.';
    case 'staffing': return 'Your venture is chosen. Pick its team and press Start work; nothing runs on it until then.';
    case 'spend_cap': return 'Daily spend cap reached, resumes tomorrow. Only hosted workers are on the team right now; hire a Local worker or raise the cap in Settings → Models to keep going today.';
    case 'not_connected': return 'Claude isn\u2019t connected, so the hosted workers are waiting. Connect it in Settings → Models, or hire a Local worker.';
    case 'hosted_limit': return 'The hosted workers did their automatic turns for today. Assignments still run, and Local workers keep going.';
    case 'daily_limit': return `The team did its ${AUTO_RUNS_PER_DAY} turns for today and picks up again tomorrow. Assignments still run.`;
    default: return 'Nobody is working right now.';
  }
}
