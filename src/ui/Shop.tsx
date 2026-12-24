export interface ShopItem {
  id: string;
  name: string;
  description: string;
  price: number;
}

/** Permanent purchases: bought once with clinic points, active in every level afterwards. */
export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'chairs',
    name: 'كراسي انتظار مريحة',
    description: 'صبر المرضى بيزيد ٣ ثواني بكل مرحلة.',
    price: 200,
  },
  {
    id: 'records',
    name: 'نظام ملفات سريع',
    description: 'التسجيل بيخلص بـ١٫٢ ثانية بدل ٢ ثانية بكل مرحلة.',
    price: 250,
  },
  {
    id: 'sterilizer',
    name: 'عربة تعقيم',
    description: 'تنظيف السرير بيصير أرخص بـ٢ جنيه فلسطيني بكل مرحلة.',
    price: 300,
  },
  {
    id: 'light',
    name: 'إضاءة علاجية',
    description: 'سرعتك بالعلاج بتزيد ١٠٪ بكل مرحلة.',
    price: 350,
  },
  {
    id: 'device',
    name: 'جهاز موجات محمول',
    description: '+١٠ جنيه فلسطيني للحالات المناسبة بكل مرحلة.',
    price: 600,
  },
];

interface ShopProps {
  wallet: number;
  ownedItems: string[];
  onBack: () => void;
  onBuy: (item: ShopItem) => void;
}

export default function Shop({ wallet, ownedItems, onBack, onBuy }: ShopProps) {
  return (
    <main className="page">
      <div className="page__inner">
        <button type="button" className="btn btn--ghost back-btn" onClick={onBack}>
          ← رجوع
        </button>
        <h1 className="page__title">متجر العيادة</h1>
        <p className="page__lead">
          نقاطك: <strong>{wallet} نقطة</strong>. اشتري مرة وحدة، والمشتريات بتضل معك وشغالة بكل
          المراحل الجاي. النقاط بتتجمّع من الفوز بالمراحل وتحسين نجومها.
        </p>

        {SHOP_ITEMS.map((item) => {
          const owned = ownedItems.includes(item.id);
          const affordable = wallet >= item.price;
          return (
            <section key={item.id} className="card">
              <div className="shop-item__head">
                <h2 className="section-title">{item.name}</h2>
                <span className="chip">{owned ? 'تم الشراء ✓' : `${item.price} نقطة`}</span>
              </div>
              <p className="page__lead">{item.description}</p>
              <button
                type="button"
                className="btn btn--secondary"
                disabled={owned || !affordable}
                onClick={() => onBuy(item)}
              >
                {owned ? 'معك بشكل دائم ✓' : affordable ? 'اشتري هلق' : 'نقاطك ما بتكفي'}
              </button>
            </section>
          );
        })}
      </div>
    </main>
  );
}
