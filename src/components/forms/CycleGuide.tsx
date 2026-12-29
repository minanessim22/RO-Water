import React from 'react';
import type { CycleDef } from '../../domain/formRegistry.ts';
import { CYCLE_GUIDE, getForm } from '../../domain/formRegistry.ts';
import { Icon } from './FormIcons.tsx';

interface CycleCardsProps {
  cycles: CycleDef[];
  onOpenForm: (code: string) => void;
}

/**
 * F-00 document-cycle cards, rendered on the department page(s) involved in
 * each cycle. Numbers stay the original F-00 order (1 = purchase, 2 = issue,
 * 3 = production, 4 = sales) even when only one or two cards are shown.
 */
export const CycleCards: React.FC<CycleCardsProps> = ({ cycles, onOpenForm }) => (
  <>
    {cycles.map((cycle) => {
      const number = CYCLE_GUIDE.cycles.findIndex((c) => c.id === cycle.id) + 1;
      return (
        <article className="fm-cycle" key={cycle.id}>
          <h3>
            <span className="fm-cycle-no">{number}</span>
            {cycle.title}
          </h3>
          <ol className="fm-steps">
            {cycle.steps.map((step, stepIndex) => {
              const form = step.code ? getForm(step.code) : undefined;
              const content = (
                <>
                  <span className={`fm-step-code${form ? '' : ' is-soft'}`}>
                    {step.code ?? '—'}
                  </span>
                  <span className="fm-step-ar">{step.ar}</span>
                  <span className="fm-step-dept">{step.dept}</span>
                </>
              );
              const key = `${cycle.id}-${stepIndex}`;
              return (
                <li key={key}>
                  {form ? (
                    <button
                      type="button"
                      className="fm-step is-link"
                      onClick={() => onOpenForm(form.code)}
                      title={`فتح النموذج ${form.code} — ${form.ar}`}
                    >
                      {content}
                    </button>
                  ) : (
                    <span className="fm-step">{content}</span>
                  )}
                </li>
              );
            })}
          </ol>
          {cycle.note && (
            <p className="fm-cycle-note">
              <Icon name="info" size={15} />
              <span>{cycle.note}</span>
            </p>
          )}
        </article>
      );
    })}
  </>
);

/** The five fixed rules of F-00 (kept on the hub because they apply everywhere). */
export const RulesList: React.FC = () => (
  <ol>
    {CYCLE_GUIDE.rules.map((rule, index) => (
      <li key={rule}>
        <span className="fm-rule-no">{index + 1}</span>
        <span>{rule}</span>
      </li>
    ))}
  </ol>
);
