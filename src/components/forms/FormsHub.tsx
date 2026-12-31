import React from 'react';
import type { CSSProperties } from 'react';
import type { DeptId } from '../../domain/forms.ts';
import {
  CYCLE_GUIDE,
  DEPARTMENTS,
  FORMS,
  departmentFormCount,
} from '../../domain/formRegistry.ts';
import { RulesList } from './CycleGuide.tsx';
import { Icon } from './FormIcons.tsx';
import { SavedDocsRegister } from './SavedDocsRegister.tsx';

interface FormsHubProps {
  canWrite: boolean;
  onOpenDept: (dept: DeptId) => void;
}

/**
 * Documents centre landing page: hero, one card per department and the five
 * system-wide F-00 rules. Each document-cycle guide now lives on the department
 * page(s) that take part in it (see DepartmentView / cyclesForDepartment).
 */
export const FormsHub: React.FC<FormsHubProps> = ({ canWrite, onOpenDept }) => (
  <div className="fm-view fm-hub" dir="rtl" lang="ar">
    <header className="fm-hero">
      <div className="fm-hero-copy">
        <span className="fm-eyebrow">
          <span className="fm-eyebrow-dot" aria-hidden="true" /> Documents Centre · F-00
        </span>
        <h1>Forms &amp; Documents</h1>
        <p>
          الدورة المستندية لنظام المخازن — لكل إدارة صفحتها ونماذجها ودليل دورتها. عبّئ النموذج،
          احفظه، اطبعه أو استخرجه PDF بضغطة واحدة.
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

    </header>

    <section className="fm-hub-section" aria-labelledby="fm-depts-title">
      <div className="fm-section-head">
        <div>
          <span className="fm-kicker">صفحات الإدارات</span>
          <h2 id="fm-depts-title">اختر الإدارة</h2>
        </div>
        <p>
          كل إدارة لها صفحتها: نماذجها، النماذج المشتركة التي تشارك في توقيعها أو اعتمادها، ودليل
          الدورات المستندية التي تشارك فيها.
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

    <SavedDocsRegister />

    <section className="fm-guide fm-guide--rules" aria-labelledby="fm-guide-title">
      <div className="fm-section-head">
        <div>
          <span className="fm-kicker">الدليل · F-00</span>
          <h2 id="fm-guide-title">قواعد ثابتة</h2>
        </div>
        <p>
          القواعد الخمس التي تحكم الدورة المستندية. أدلة دورات الشراء والصرف والإنتاج والبيع أصبحت
          داخل صفحة كل إدارة معنية بها.
        </p>
      </div>
      <div className="fm-rules">
        <RulesList />
      </div>
    </section>

    <div className="fm-foot">
      مصدر النماذج: «الدورة المستندية لنظام المخازن» — شركة بانوراما للمشروبات · مصنع المياه.
      تُحفظ المستندات في نظام المخازن المتكامل.
    </div>
  </div>
);
