import React from 'react';
import type { CSSProperties } from 'react';
import type { DeptId } from '../../domain/forms.ts';
import {
  CYCLE_GUIDE,
  DEPARTMENTS,
  FORMS,
  departmentFormCount,
  getForm,
} from '../../domain/formRegistry.ts';
import { DropletMark, Icon } from './FormIcons.tsx';

interface FormsHubProps {
  canWrite: boolean;
  onOpenDept: (dept: DeptId) => void;
  onOpenForm: (code: string) => void;
}

/**
 * Documents centre landing page: hero, one card per department and the F-00
 * document-cycle guide (clickable steps + the five fixed rules).
 */
export const FormsHub: React.FC<FormsHubProps> = ({ canWrite, onOpenDept, onOpenForm }) => (
  <div className="fm-view fm-hub" dir="rtl" lang="ar">
    <header className="fm-hero">
      <div className="fm-hero-copy">
        <span className="fm-eyebrow">
          <span className="fm-eyebrow-dot" aria-hidden="true" /> مركز المستندات · F-00
        </span>
        <h1>النماذج والمستندات</h1>
        <p>
          الدورة المستندية لنظام المخازن — لكل إدارة صفحتها ونماذجها. عبّئ النموذج، احفظه،
          اطبعه أو استخرجه PDF بضغطة واحدة.
        </p>
        <div className="fm-hero-chips">
          <span>
            <b>{FORMS.length}</b> نموذجًا
          </span>
          <span>
            <b>{DEPARTMENTS.length}</b> إدارات
          </span>
          <span>
            <b>{CYCLE_GUIDE.cycles.length}</b> دورات مستندية
          </span>
          <span>
            <b>{CYCLE_GUIDE.rules.length}</b> قواعد ثابتة
          </span>
        </div>
        {!canWrite && (
          <div className="fm-hero-note">
            <Icon name="lock" size={15} /> وضع العرض فقط — يمكنك فتح النماذج والطباعة والتصدير.
            التعديل متاح لحسابات المحررين.
          </div>
        )}
      </div>

      <div className="fm-hero-art" aria-hidden="true">
        <div className="fm-art-glow" />
        <div className="fm-art-sheet fm-art-sheet--back" />
        <div className="fm-art-sheet fm-art-sheet--mid" />
        <div className="fm-art-sheet fm-art-sheet--front">
          <span className="fm-art-brand">
            <span className="fm-art-drop">
              <DropletMark size={24} />
            </span>
            <span className="fm-art-brandline" />
          </span>
          <span className="fm-art-title" />
          <span className="fm-art-meta">
            <i />
            <i />
            <i />
          </span>
          <span className="fm-art-lines">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="fm-art-table">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="fm-art-sig">
            <i />
            <i />
            <i />
          </span>
          <span className="fm-art-stamp">
            <Icon name="check" size={20} />
          </span>
        </div>
      </div>
    </header>

    <section className="fm-hub-section" aria-labelledby="fm-depts-title">
      <div className="fm-section-head">
        <div>
          <span className="fm-kicker">صفحات الإدارات</span>
          <h2 id="fm-depts-title">اختر الإدارة</h2>
        </div>
        <p>
          كل إدارة لها صفحتها: نماذجها الأساسية، والنماذج المشتركة التي تشارك في توقيعها أو
          اعتمادها.
        </p>
      </div>
      <div className="fm-dept-grid">
        {DEPARTMENTS.map((dept, index) => {
          const count = departmentFormCount(dept.id);
          return (
            <button
              key={dept.id}
              type="button"
              className={`fm-dept-card fm-dept-${dept.id}`}
              style={{ '--i': index } as CSSProperties}
              onClick={() => onOpenDept(dept.id)}
              aria-label={`فتح صفحة ${dept.ar}`}
            >
              <span className="fm-dept-card-top">
                <span className="fm-dept-ico">
                  <Icon name={dept.icon} size={26} />
                </span>
                <span className="fm-dept-go" aria-hidden="true">
                  <Icon name="chevron-left" size={18} />
                </span>
              </span>
              <span className="fm-dept-en">{dept.en}</span>
              <strong className="fm-dept-ar">{dept.ar}</strong>
              <span className="fm-dept-tagline">{dept.tagline}</span>
              <span className="fm-dept-desc">{dept.description}</span>
              <span className="fm-dept-foot">
                <span className="fm-dept-count">
                  <b>{count}</b> نموذج
                </span>
                <span className="fm-dept-open">فتح الصفحة</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>

    <section className="fm-guide" aria-labelledby="fm-guide-title">
      <div className="fm-section-head">
        <div>
          <span className="fm-kicker">الدليل · F-00</span>
          <h2 id="fm-guide-title">الدورة المستندية لنظام المخازن</h2>
        </div>
        <p>{CYCLE_GUIDE.subtitle}</p>
      </div>
      <div className="fm-cycles">
        {CYCLE_GUIDE.cycles.map((cycle, cycleIndex) => (
          <article className="fm-cycle" key={cycle.id}>
            <h3>
              <span className="fm-cycle-no">{cycleIndex + 1}</span>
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
        ))}
      </div>
      <div className="fm-rules">
        <h3>
          <span className="fm-rules-ico">
            <Icon name="shield" size={20} />
          </span>
          قواعد ثابتة
        </h3>
        <ol>
          {CYCLE_GUIDE.rules.map((rule, index) => (
            <li key={rule}>
              <span className="fm-rule-no">{index + 1}</span>
              <span>{rule}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>

    <div className="fm-foot">
      مصدر النماذج: «الدورة المستندية لنظام المخازن» — شركة بانوراما للمشروبات · مصنع المياه.
      تُحفظ المستندات في نظام المخازن المتكامل.
    </div>
  </div>
);
