import React from 'react';
import type { CSSProperties } from 'react';
import type { DeptId, FormDef } from '../../domain/forms.ts';
import {
  cyclesForDepartment,
  formsForDepartment,
  getDepartment,
} from '../../domain/formRegistry.ts';
import { CycleCards } from './CycleGuide.tsx';
import { Icon } from './FormIcons.tsx';

interface DepartmentViewProps {
  deptId: DeptId;
  onBack: () => void;
  onOpenForm: (code: string) => void;
}

interface FormCardProps {
  form: FormDef;
  index: number;
  shared?: boolean;
  onOpen: () => void;
}

const FormCard: React.FC<FormCardProps> = ({ form, index, shared, onOpen }) => {
  const owner = getDepartment(form.owner);
  const sigCount = form.signatures?.length ?? 0;
  return (
    <button
      type="button"
      className={`fm-form-card fm-dept-${form.owner}`}
      style={{ '--i': index } as CSSProperties}
      onClick={onOpen}
      aria-label={`فتح النموذج ${form.code} — ${form.ar}`}
    >
      <span className="fm-form-top">
        <span className="fm-form-code">
          <Icon name={form.icon} size={16} /> {form.code}
        </span>
        {shared && owner && <span className="fm-form-owner">{owner.ar}</span>}
      </span>
      <strong className="fm-form-ar">{form.ar}</strong>
      <span className="fm-form-en">{form.en}</span>
      <span className="fm-form-summary">{form.summary}</span>
      <span className="fm-form-foot">
        <span className="fm-form-meta">
          {sigCount > 0 ? `${sigCount} اعتمادات` : 'بطاقات قص ولصق'}
        </span>
        <span className="fm-form-open">
          فتح النموذج <Icon name="chevron-left" size={15} />
        </span>
      </span>
    </button>
  );
};

/** One department page: its core forms first, then forms it co-signs. */
export const DepartmentView: React.FC<DepartmentViewProps> = ({ deptId, onBack, onOpenForm }) => {
  const dept = getDepartment(deptId);
  if (!dept) return null;
  const { owned, shared } = formsForDepartment(deptId);
  const cycles = cyclesForDepartment(deptId);

  return (
    <div className={`fm-view fm-dept-page fm-dept-${dept.id}`} dir="rtl" lang="ar">
      <div className="fm-crumbs">
        <button type="button" className="fm-back" onClick={onBack}>
          <Icon name="arrow-right" size={16} /> كل الإدارات
        </button>
        <nav className="fm-breadcrumb" aria-label="مسار التنقل">
          <span>Forms &amp; Documents</span>
          <Icon name="chevron-left" size={13} />
          <b>{dept.ar}</b>
        </nav>
      </div>

      <header className="fm-dept-hero">
        <span className="fm-dept-hero-ico">
          <Icon name={dept.icon} size={36} />
        </span>
        <div className="fm-dept-hero-text">
          <span className="fm-kicker">{dept.en}</span>
          <h1>{dept.ar}</h1>
          <p>{dept.description}</p>
          <div className="fm-hero-chips">
            <span>
              <b>{owned.length}</b> {owned.length === 1 ? 'نموذج أساسي' : 'نماذج أساسية'}
            </span>
            {shared.length > 0 && (
              <span>
                <b>{shared.length}</b> {shared.length === 1 ? 'نموذج مشترك' : 'نماذج مشتركة'}
              </span>
            )}
          </div>
        </div>
      </header>

      {owned.length > 0 && (
        <section className="fm-hub-section" aria-labelledby="fm-owned-title">
          <div className="fm-section-head">
            <div>
              <span className="fm-kicker">أساسية</span>
              <h2 id="fm-owned-title">نماذج تخص الإدارة</h2>
            </div>
            <p>اختر نموذجًا لتعبئة مستند جديد أو فتح مستند محفوظ.</p>
          </div>
          <div className="fm-form-grid">
            {owned.map((form, index) => (
              <FormCard
                key={form.code}
                form={form}
                index={index}
                onOpen={() => onOpenForm(form.code)}
              />
            ))}
          </div>
        </section>
      )}

      {shared.length > 0 && (
        <section className="fm-hub-section" aria-labelledby="fm-shared-title">
          <div className="fm-section-head">
            <div>
              <span className="fm-kicker">مشتركة</span>
              <h2 id="fm-shared-title">
                {owned.length > 0 ? 'نماذج مشتركة مع الإدارات' : 'نماذج تشارك فيها الإدارة'}
              </h2>
            </div>
            <p>
              نماذج مملوكة لإدارة أخرى وتُوقَّع أو تُعتمد من {dept.ar}.
            </p>
          </div>
          <div className="fm-form-grid">
            {shared.map((form, index) => (
              <FormCard
                key={form.code}
                form={form}
                index={index}
                shared
                onOpen={() => onOpenForm(form.code)}
              />
            ))}
          </div>
        </section>
      )}

      {owned.length === 0 && shared.length === 0 && (
        <div className="fm-empty">لا توجد نماذج مرتبطة بهذه الإدارة حاليًا.</div>
      )}

      {cycles.length > 0 && (
        <section className="fm-guide fm-dept-guide" aria-labelledby="fm-dept-guide-title">
          <div className="fm-section-head">
            <div>
              <span className="fm-kicker">الدليل · F-00</span>
              <h2 id="fm-dept-guide-title">دليل الدورة المستندية</h2>
            </div>
            <p>
              الدورات التي تشارك فيها {dept.ar} — اضغط على أي خطوة لفتح نموذجها.
            </p>
          </div>
          <div className="fm-cycles">
            <CycleCards cycles={cycles} onOpenForm={onOpenForm} />
          </div>
        </section>
      )}

      <div className="fm-dept-foot">
        <button type="button" className="fm-btn" onClick={onBack}>
          <Icon name="arrow-right" size={16} /> رجوع إلى كل الإدارات
        </button>
      </div>
    </div>
  );
};
