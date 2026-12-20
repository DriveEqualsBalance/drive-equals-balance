import { clock } from '@/lib/pass-plan-progress'
import { passPlanFinalQuizUrl, passPlanQuizUrl, passPlanUrl } from '@/lib/site-urls'

/**
 * "Next up" in the members area: the next video (with its thumbnail and how far into it the member
 * is), guidance page or quiz. Videos and guidance open on the Pass Plan page, in its player or
 * guidance overlay, which is where watching to the end or opening the guidance ticks it off;
 * quizzes open on their own page.
 * @param {{ task: { kind: 'video' | 'guide' | 'quiz' | 'final', item: { id: string } | null, index?: number, title: string, from?: string, videoId?: string }, area: string, progress?: { at: number, len: number } }} props
 */
export default function PlanNextUp({ task, area, progress }) {
  const isVideo = task.kind === 'video'
  const isQuiz = task.kind === 'quiz' || task.kind === 'final'
  const href =
    task.kind === 'final'
      ? passPlanFinalQuizUrl
      : task.kind === 'quiz'
        ? passPlanQuizUrl(task.item.id)
        : isVideo
          ? `${passPlanUrl}#watch-${task.item.id}`
          : `${passPlanUrl}#read-${task.item.id}-${task.index}`
  const started = isVideo && progress?.at > 0
  const percent = started ? Math.min(100, (progress.at / progress.len) * 100) : 0

  return (
    <div className={`next-up${isVideo ? ' next-up--video' : ''}`}>
      {isVideo ? (
        <a className="next-up__thumb" href={href} tabIndex={-1} aria-hidden="true">
          <img src={`https://i.ytimg.com/vi/${task.videoId}/mqdefault.jpg`} alt="" width="320" height="180" decoding="async" />
          <span className="next-up__play"></span>
          {started ? (
            <svg className="next-up__seen" viewBox="0 0 100 4" preserveAspectRatio="none" focusable="false">
              <rect className="bar__track" width="100" height="4" />
              <rect className="bar__fill" width={percent} height="4" />
            </svg>
          ) : null}
        </a>
      ) : null}
      <div className="next-up__text">
        <p className="next-up__label">Next up · {area}</p>
        <h3 className="next-up__task">
          {task.kind === 'final'
            ? 'Take the final quiz'
            : task.kind === 'quiz'
              ? 'Take the quiz for this area'
              : isVideo
                ? `Watch “${task.title}”`
                : `Read ${task.from}: ${task.title}`}
        </h3>
        {started ? (
          <p className="next-up__hint">
            You’re {clock(progress.at)} into {clock(progress.len)}. Watch to the end to tick it off.
          </p>
        ) : null}
        <div className="next-up__actions">
          <a className="button button--primary" href={href}>
            {started ? 'Carry on watching' : isQuiz ? 'Start the quiz' : isVideo ? 'Watch now' : 'Read now'}
          </a>
          <a className="button button--secondary" href={`${passPlanUrl}#skill-results`}>
            Continue my pass plan
          </a>
        </div>
      </div>
    </div>
  )
}
