import { useMemo, useState } from 'react';
import type { ChoiceOptionDef, Gender, LevelChoiceDef, LevelDef } from '../game/types';
import type { LevelSetup } from '../logic/state';
import { formatMoney } from './format';

interface SetupProps {
  level: LevelDef;
  playerGender: Gender;
  onBack: () => void;
  onStart: (setup: LevelSetup) => void;
}

const GROUP_TITLES: Record<LevelChoiceDef['kind'], string> = {
  rent: 'اختر المكان (الإيجار)',
  beds: 'الأسرة',
  section: 'القسم',
  secondSection: 'القسم الثاني',
  negotiate: 'التفاوض على الإيجار',
  lease: 'عقود الإيجار',
  device: 'الجهاز',
  pricing: 'سعر الجلسة',
  marketing: 'التسويق',
  budget: 'توزيع الميزانية',
  license: 'قائمة الترخيص',
  layout: 'التخطيط الداخلي',
};

const GRID_COLS = 4;
const GRID_ROWS = 3;

function optionDetail(option: ChoiceOptionDef, kind: LevelChoiceDef['kind']): string {
  if (option.description) {
    return option.description;
  }
  switch (kind) {
    case 'rent':
      return `الإيجار ${formatMoney(option.cost ?? 0)} · مريض كل ${option.spawnIntervalSeconds ?? '؟'} ثانية`;
    case 'lease':
      return `الإيجار ${formatMoney(option.rent ?? 0)} · مقدم ${formatMoney(option.cost ?? 0)} · صيانة ${formatMoney(option.maintenance ?? 0)}`;
    case 'secondSection': {
      const parts: string[] = [];
      if ((option.cost ?? 0) > 0) parts.push(`تجهيز ${formatMoney(option.cost ?? 0)}`);
      if ((option.salaryCost ?? 0) > 0)
        parts.push(`راتب معالج ${formatMoney(option.salaryCost ?? 0)}`);
      return parts.join(' · ') || 'بدون تكلفة إضافية';
    }
    case 'negotiate': {
      const parts: string[] = [];
      if (option.rentDelta) parts.push(`يغيّر الإيجار ${formatMoney(option.rentDelta)}`);
      if (option.upkeepCash) parts.push(`دفع مقدم ${formatMoney(option.upkeepCash)}`);
      return parts.join(' · ') || 'بدون تغيير';
    }
    case 'pricing':
      return `الجلسة ${formatMoney(option.sessionPrice ?? 0)} · مريض كل ${option.spawnIntervalSeconds ?? '؟'} ثانية`;
    case 'device':
      return `${formatMoney(option.cost ?? 0)} · +${formatMoney(option.deviceBonus ?? 0)} للحالات المناسبة`;
    default:
      return option.cost ? formatMoney(option.cost) : '';
  }
}

export default function Setup({ level, playerGender, onBack, onStart }: SetupProps) {
  const [selections, setSelections] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const choice of level.choices) {
      // Section is derived from the player's gender; license and layout use
      // their own dedicated controls.
      if (
        choice.kind === 'license' ||
        choice.kind === 'layout' ||
        choice.kind === 'section'
      ) {
        continue;
      }
      const first = choice.options[0];
      if (first) {
        initial[choice.id] = first.id;
      }
    }
    return initial;
  });

  const licenseOptions = useMemo(
    () =>
      level.choices
        .filter((choice) => choice.kind === 'license')
        .flatMap((choice) => choice.options),
    [level.choices],
  );
  const [licenseSelected, setLicenseSelected] = useState<Set<string>>(
    () => new Set(licenseOptions.map((option) => option.id)),
  );

  const [layoutPlacements, setLayoutPlacements] = useState<Record<string, number>>({});
  const [layoutSelectedItem, setLayoutSelectedItem] = useState<string | null>(null);

  const selectedOption = (kind: LevelChoiceDef['kind']): ChoiceOptionDef | undefined =>
    level.choices
      .filter((choice) => choice.kind === kind)
      .map((choice) =>
        choice.options.find((option) => option.id === selections[choice.id]),
      )
      .find((option) => option !== undefined);

  const selectedOptions = useMemo(
    () =>
      level.choices
        .filter(
          (choice) =>
            choice.kind !== 'license' &&
            choice.kind !== 'layout' &&
            choice.kind !== 'section',
        )
        .map((choice) =>
          choice.options.find((option) => option.id === selections[choice.id]),
        ),
    [level.choices, selections],
  );

  const rentOption = selectedOption('rent');
  const leaseOption = selectedOption('lease');
  const bedsOption = selectedOption('beds');
  const secondSectionOption = selectedOption('secondSection');
  const pricingOption = selectedOption('pricing');
  const deviceOption = selectedOption('device');
  const marketingOption = selectedOption('marketing');

  const negotiateDelta = selectedOptions.reduce(
    (sum, option) => sum + (option?.rentDelta ?? 0),
    0,
  );
  const finalRent =
    leaseOption?.rent ?? rentOption?.cost ?? (level.prices.rent ?? 0) + negotiateDelta;
  const spawnIntervalSeconds =
    (leaseOption ?? rentOption)?.spawnIntervalSeconds ??
    pricingOption?.spawnIntervalSeconds ??
    level.prices.spawnIntervalSeconds ??
    14;
  const beds = bedsOption?.beds ?? 1;
  const bedsCost = beds * level.prices.bed;
  const leaseCost = leaseOption?.cost ?? 0;
  const secondEquipmentCost = secondSectionOption?.cost ?? 0;
  const salariesCost = secondSectionOption?.salaryCost ?? 0;

  const licenseCost = licenseOptions
    .filter((option) => licenseSelected.has(option.id))
    .reduce((sum, option) => sum + (option.cost ?? 0), 0);
  const licenseDelay = licenseOptions
    .filter((option) => licenseSelected.has(option.id))
    .reduce((sum, option) => sum + (option.spawnDelaySeconds ?? 0), 0);
  const hasLicense = licenseOptions.length > 0;
  const licensePassed = hasLicense && licenseOptions.every((o) => licenseSelected.has(o.id));

  const deviceCost = deviceOption?.cost ?? 0;
  const marketingCost = marketingOption?.cost ?? 0;
  const upfrontFees =
    selectedOptions.reduce((sum, option) => sum + (option?.upkeepCash ?? 0), 0) +
    licenseCost +
    deviceCost +
    marketingCost;
  const sessionPrice = pricingOption?.sessionPrice ?? level.prices.session;
  const hireGender: Gender | undefined = secondSectionOption?.hireOtherGender
    ? playerGender === 'female'
      ? 'male'
      : 'female'
    : undefined;
  const therapistSpeed = (() => {
    const speeds = selectedOptions
      .filter((option) => option && option.id !== secondSectionOption?.id)
      .map((option) => option?.speedMultiplier)
      .filter((speed): speed is number => speed !== undefined);
    return speeds.length > 0 ? Math.max(...speeds) : undefined;
  })();
  const hireSpeed = secondSectionOption?.speedMultiplier;

  const layoutItems = useMemo(
    () => [
      { id: 'reception', label: 'الاستقبال' },
      ...Array.from({ length: beds }, (_, index) => ({
        id: `bed-${index + 1}`,
        label: `سرير ${index + 1}`,
      })),
      ...Array.from({ length: 3 }, (_, index) => ({
        id: `chair-${index + 1}`,
        label: `كرسي انتظار ${index + 1}`,
      })),
    ],
    [beds],
  );
  const hasLayout = level.choices.some((choice) => choice.kind === 'layout');
  const layoutComplete =
    !hasLayout || layoutItems.every((item) => layoutPlacements[item.id] !== undefined);

  let patienceBonus = 0;
  let layoutAvgDistance: number | null = null;
  if (hasLayout && layoutComplete) {
    const receptionCell = layoutPlacements['reception'];
    const bedCells = layoutItems
      .filter((item) => item.id.startsWith('bed-'))
      .map((item) => layoutPlacements[item.id])
      .filter((cell): cell is number => cell !== undefined);
    if (receptionCell !== undefined && bedCells.length > 0) {
      const rx = receptionCell % GRID_COLS;
      const ry = Math.floor(receptionCell / GRID_COLS);
      const distances = bedCells.map((cell) => {
        const bx = cell % GRID_COLS;
        const by = Math.floor(cell / GRID_COLS);
        return Math.abs(bx - rx) + Math.abs(by - ry);
      });
      layoutAvgDistance =
        distances.reduce((sum, value) => sum + value, 0) / distances.length;
      patienceBonus = Math.round(
        Math.max(-4, Math.min(8, (7 - layoutAvgDistance) * 1.5)),
      );
    }
  }

  const totalUpfront =
    finalRent + bedsCost + leaseCost + secondEquipmentCost + salariesCost + upfrontFees;
  const remaining = level.startingBudget - totalUpfront;
  const invalid =
    remaining < 0 ||
    selectedOptions.some((option) => option === undefined) ||
    !layoutComplete;

  const start = () => {
    if (invalid) {
      return;
    }
    onStart({
      rentCost: finalRent,
      spawnIntervalSeconds,
      openSection: playerGender,
      beds,
      hireGender,
      salariesCost,
      extraEquipmentCost: leaseCost + secondEquipmentCost,
      upfrontFees,
      leaseOptionId: leaseOption?.id,
      sessionPrice,
      patienceBonus,
      spawnDelaySeconds: licenseDelay,
      licensePassed,
      deviceBonus: deviceOption?.deviceBonus ?? 0,
      deviceCost,
      marketingCost,
      spawnMultiplier: marketingOption?.spawnMultiplier ?? 1,
      spawnMultiplierDelaySeconds: marketingOption?.spawnDelaySeconds ?? 0,
      therapistSpeed,
      hireSpeed,
    });
  };

  const summaryRows: { label: string; amount: number }[] = [
    { label: 'الإيجار النهائي', amount: finalRent },
    { label: `الأسرة (${beds})`, amount: bedsCost },
  ];
  if (leaseCost > 0) summaryRows.push({ label: 'مقدم العقد', amount: leaseCost });
  if (secondEquipmentCost > 0)
    summaryRows.push({ label: 'تجهيز القسم الثاني', amount: secondEquipmentCost });
  if (salariesCost > 0) summaryRows.push({ label: 'رواتب المعالجين', amount: salariesCost });
  if (upfrontFees > 0) summaryRows.push({ label: 'مدفوعات مقدمة', amount: upfrontFees });

  const hasSecondSectionChoice = level.choices.some((c) => c.kind === 'secondSection');

  const toggleLicense = (optionId: string) => {
    setLicenseSelected((prev) => {
      const next = new Set(prev);
      if (next.has(optionId)) {
        next.delete(optionId);
      } else {
        next.add(optionId);
      }
      return next;
    });
  };

  const layoutCellClick = (cell: number) => {
    setLayoutPlacements((prev) => {
      const next: Record<string, number> = {};
      for (const [itemId, placedCell] of Object.entries(prev)) {
        if (placedCell !== cell && itemId !== layoutSelectedItem) {
          next[itemId] = placedCell;
        }
      }
      if (layoutSelectedItem) {
        next[layoutSelectedItem] = cell;
      }
      return next;
    });
  };

  const layoutItemAt = (cell: number) =>
    layoutItems.find((item) => layoutPlacements[item.id] === cell);

  return (
    <main className="page">
      <div className="page__inner">
        <button type="button" className="btn btn--ghost back-btn" onClick={onBack}>
          → الخريطة
        </button>
        <h1 className="page__title">
          المستوى {level.id}: {level.title}
        </h1>
        <p className="page__lead">{level.goal}</p>
        <p className="page__lead">
          الميزانية {formatMoney(level.startingBudget)} · الوقت {level.timeLimit / 60} دقائق ·
          الجلسة {formatMoney(sessionPrice)}
        </p>

        <div
          className={`section-banner ${
            playerGender === 'female' ? 'section-banner--women' : 'section-banner--men'
          }`}
        >
          قسمك: {playerGender === 'female' ? 'قسم النساء' : 'قسم الرجال'}
        </div>
        <p className="page__lead">
          {hasSecondSectionChoice
            ? 'تقدر تفتح القسم التاني دلوقتي بتوظيف معالج من الجنس التاني.'
            : 'القسم الآخر يُفتح لاحقًا بتوظيف معالج من الجنس الآخر — وهو درسك في المستوى الثاني.'}
        </p>

        {level.choices.map((choice) => {
          // The opened section is always the player's own gender section;
          // it is never a choice.
          if (choice.kind === 'section') {
            return null;
          }
          if (choice.kind === 'license') {
            return (
              <section key={choice.id}>
                <h2 className="section-title">{choice.title ?? GROUP_TITLES[choice.kind]}</h2>
                <p className="page__lead">
                  علّم على البنود اللي هتنفذها. لو نقص بند، التفتيش ممكن يغرّمك.
                </p>
                <div className="choice-grid">
                  {choice.options.map((option) => {
                    const selected = licenseSelected.has(option.id);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        className={`choice ${selected ? 'is-selected' : ''}`}
                        onClick={() => toggleLicense(option.id)}
                      >
                        <span className="choice__title">
                          {selected ? '✓ ' : ''} {option.label}
                        </span>
                        <span className="choice__sub">
                          {option.description ??
                            `${formatMoney(option.cost ?? 0)}${
                              option.spawnDelaySeconds
                                ? ` · انتظار ${option.spawnDelaySeconds} ثانية`
                                : ''
                            }`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          }

          if (choice.kind === 'layout') {
            return (
              <section key={choice.id}>
                <h2 className="section-title">{choice.title ?? GROUP_TITLES[choice.kind]}</h2>
                <p className="page__lead">
                  اختار عنصر وبعدين انقر خلية على الشبكة عشان تحطه. قرب الأسرة من الاستقبال
                  يقلل مشي المريض ويزوّد صبره.
                </p>
                <div className="layout-items">
                  {layoutItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`btn btn--secondary btn--small ${
                        layoutSelectedItem === item.id ? 'layout-item--selected' : ''
                      }`}
                      aria-pressed={layoutSelectedItem === item.id}
                      onClick={() =>
                        setLayoutSelectedItem(layoutSelectedItem === item.id ? null : item.id)
                      }
                    >
                      {item.label}
                      {layoutPlacements[item.id] !== undefined
                        ? ` ✓ (خلية ${layoutPlacements[item.id] + 1})`
                        : ''}
                    </button>
                  ))}
                </div>
                <div className="layout-grid" role="grid" aria-label="شبكة التخطيط">
                  {Array.from({ length: GRID_COLS * GRID_ROWS }, (_, cell) => {
                    const item = layoutItemAt(cell);
                    return (
                      <button
                        key={cell}
                        type="button"
                        className={`layout-cell ${item ? 'layout-cell--filled' : ''}`}
                        onClick={() => layoutCellClick(cell)}
                      >
                        {item ? item.label : cell + 1}
                      </button>
                    );
                  })}
                </div>
                {layoutAvgDistance !== null ? (
                  <p className="page__lead">
                    متوسط مسافة الاستقبال للأسرة: {layoutAvgDistance.toFixed(1)} خلية — تأثير
                    الصبر: {patienceBonus >= 0 ? `+${patienceBonus}` : patienceBonus} ثانية
                  </p>
                ) : (
                  <p className="page__lead">وزّع كل العناصر على الشبكة عشان تبدأ.</p>
                )}
              </section>
            );
          }

          return (
            <section key={choice.id}>
              <h2 className="section-title">{choice.title ?? GROUP_TITLES[choice.kind]}</h2>
              <div
                className="choice-grid"
                role="radiogroup"
                aria-label={choice.title ?? GROUP_TITLES[choice.kind]}
              >
                {choice.options.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selections[choice.id] === option.id}
                    className={`choice ${selections[choice.id] === option.id ? 'is-selected' : ''}`}
                    onClick={() =>
                      setSelections((prev) => ({ ...prev, [choice.id]: option.id }))
                    }
                  >
                    <span className="choice__title">{option.label}</span>
                    <span className="choice__sub">{optionDetail(option, choice.kind)}</span>
                  </button>
                ))}
              </div>
            </section>
          );
        })}

        <div className="card summary">
          <div className="summary__row">
            <span>الميزانية</span>
            <span>{formatMoney(level.startingBudget)}</span>
          </div>
          {summaryRows.map((row) => (
            <div key={row.label} className="summary__row">
              <span>{row.label}</span>
              <span>−{formatMoney(row.amount)}</span>
            </div>
          ))}
          <div className="summary__row summary__row--total">
            <span>المتبقي عند الفتح</span>
            <span>{formatMoney(remaining)}</span>
          </div>
        </div>

        <button type="button" className="btn btn--primary" disabled={invalid} onClick={start}>
          افتح العيادة
        </button>
      </div>
    </main>
  );
}
