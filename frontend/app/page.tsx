import Link from "next/link";

const categories = [
  {
    title: "Short Eats & Pastries",
    description: "Cutlets, rolls, patties & savoury puffs",
    image:
      "https://lh3.googleusercontent.com/aida/ALJJyrBZkbtjH6M1JDqz4zB6Y_Jzo26s8Wtzm5FItaC7L5mCm10rmSa5T0IdHxKhpYIyzzQqpOmENos5tDkUWzXSNGPFewLHntRvx9Uab0WzOfaCxJ7_MEgD8V8ysSa-XvjQ3hxyUonD6Hcc68whoNZ1aQvYhxXI48hh1Pwmebm-0WpdXm_tIYL-KZhnamB9zlQr9yoNDsA_dWC-RFF4U6FeMq2kEkU3bOM80mC4ywWcl-w6L256D4h9JEc9",
      alt: "Golden Sri Lankan fish cutlets, rolls, and patties",
  },
  {
    title: "Dinner Packs",
    description: "Hearty rice, curries & home-cooked sides",
    image:
      "https://lh3.googleusercontent.com/aida/ALJJyrBmL2yX4hW0cE89WXljXL-TIKKLR1K18BzBtN-ANfEFGswM32yGrlL8iKyldkI74z3kxEEhWy1uADF1QSomaPy5AFR6K4hyULUzGfxfd7JNnj0GM6Qmwoiu_EDk0Brb6wwVj8OkIRrqsx7MqWvWjV3xOzMSKaoCkzaeEiOhX2s0fSVeXUAFW1iw2L5bbwzol25ptmhAT8GNKeslDJ-YyL4hL1qdttqqjYKoUKAGvU8VDuxSMo9Jy1MLWbxv",
      alt: "A home-cooked rice and curry dinner pack",
  },
  {
    title: "Pasta, Burgers & Sandwiches",
    description: "Creamy pasta bakes, brioche burgers & clubs",
    image:
      "https://lh3.googleusercontent.com/aida/ALJJyrBNtFtUBl3g3n3wVCmt-loY4qInOhfEwr0bxYYgyabVWBUMYTKDuTOn6CqZgjNAkYNF08oxPBrfztY6AbcMwP8dTpoR0eOqOHAdciCwvcSW5ndOWTQl6Be00lqAifIA6plH1gii2Q5xIdD8Bvkv62GSAKV8fRFnqbQy-LCg2qpztZTU9yUSX9l3JHfWKdRhadcYBOHxxWT1ZSckdfVw2fTF2gxMj-_e3etOkLBYwADI1WphNg",
      alt: "Creamy chicken pasta freshly prepared in a home kitchen",
  },
  {
    title: "Customised Cakes & Platters",
    description: "Made-to-order celebration cakes & party trays",
    image:
      "https://lh3.googleusercontent.com/aida/ALJJyrCl6hTZBnlCB86_7ZBZNNG-7MiKLVLKSzOfKV-03FDWs24OTYrrzfwKaxazAzRgKQGIxFZVZSVmnu0C4f-FonJzOIL_dABOr0Bv8DCgTW1OBVmCSRvgGJD1na96MO1eDdqEq95NiUZY9tSCGkOK2L5PdARKh28u1KDrwawFJY4LZ4mjmCJ2Bh3TRorMr37bK4RALmZHcxyyISFS59Uyn-9VVU_8sz-wJ1xyONqAD1gKeBJbgg",
      alt: "A decorated celebration cake",
  },
];

// Temporary display data from the Stitch reference. Replace prices with Hasi's confirmed menu prices.
const featuredProducts = [
  {
    name: "Sri Lankan Fish Cutlets (6 pcs)",
    description: "Spiced mackerel and potato rolled in crisp golden breadcrumbs, fried fresh to order.",
    price: 1250,
    availability: "Available Today",
    image: categories[0].image,
    alt: categories[0].alt,
  },
  {
    name: "Yellow Rice & Chicken Curry Pack",
    description: "Fragrant yellow rice served with chicken curry, seeni sambol, and dhal.",
    price: 1600,
    availability: "Available Today",
    image: categories[1].image,
    alt: categories[1].alt,
  },
  {
    name: "Devilled Chicken Penne Pasta",
    description: "Penne tossed in a creamy tomato-herb sauce with tender devilled chicken.",
    price: 1850,
    availability: "Made to Order",
    image: categories[2].image,
    alt: categories[2].alt,
  },
];

const galleryImages = [
  {
    src: "https://lh3.googleusercontent.com/aida/ALJJyrA0tEDh8kvQP-D1y1q6Rls3hd12v_OtamLZTEwrC6L4y7DvNVRqiy5ExQ1f0_vuO-XnRODJog4BnPYp64rsHMdTsmHpNKpyWOQJ_N_SVC72ERp32C0VjIxbc_6cKTmGUroWPxT16NdFb7BhGO9jPmNHWdvKqycq17RgVsXKSrlKJIxgV2M8kHQAXGcK5MwMc1b4Er_x4Vp0UjgNXoJ8S7GWDrh1WDQZLLB-FqNlQ45oTSxXD3wFDg",
    alt: "Homemade party snack platter",
  },
  {
    src: "https://lh3.googleusercontent.com/aida/ALJJyrBKbOytkKJ07aeDXhCmKuojp2wPzm_0pIcQlOUDBs35nCJnPBQwCPWKYeDBlYVpig90Ptwrc3q7sr3gyUOvMH9V8hC9BgsfeqB9M9jaSOmDD_V915T2KH2hZOQskoqiCEDzJtdJkPWRCqToa1HPO3tzfzWn0NGF7DdJRRhSHVPXSXyJqmcaO6ajVrTkoO33aAjwnFMsp7lFWfgbymaIrm6hcyTl99QnI7K51ii1AumXUubyY7-J",
    alt: "Homemade chicken burger",
  },
  {
    src: "https://lh3.googleusercontent.com/aida/ALJJyrBeciZStps3b4r-L3u9dn-TDjIihytvNBWzoGEfdrewt19UpX8TmYz1QMFuGVq8QJN5sLwanPlksVsAKWElcje7Rhb5mIArFVdgLim7w0Qmj8BlQYbNLsU8-7Z1j0UsQgoEJw0MdynYWY170FVYljeCXFINP1xNKnICblMHg3GUG0uk2Aytttn2qDO7nZJK5-f_kBADb0g5xOCbxun3n2Eeq1WNh4rxII6eiFoaNfgXxfjDhkDam8QS",
    alt: "Toasted chicken club sandwiches",
  },
  { src: categories[3].image, alt: categories[3].alt },
];

const values = [
  {
    icon: "skillet",
    title: "Small-Batch Fresh",
    description: "Cooked only after your order is confirmed.",
  },
  {
    icon: "cake",
    title: "Custom Creations",
    description: "Bespoke cakes & party platters with personal quotes.",
  },
  {
    icon: "favorite",
    title: "Family Care",
    description: "Clean home kitchen & warm local service.",
  },
];

function FoodImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className: string;
}) {
  return (
    // These are StitchGen's remote image assets. Load eagerly so they appear while the page is being reviewed.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} loading="eager" decoding="async" />
  );
}

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-on-surface">
      <header className="sticky top-0 z-30 border-b border-outline-variant/60 bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="Hasi's Home Made home">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <span className="material-symbols-outlined" aria-hidden="true">bakery_dining</span>
            </span>
            <span className="flex flex-col">
              <span className="font-headline text-xl font-semibold leading-none">Hasi&apos;s Home Made</span>
              <span className="mt-1 text-xs text-tertiary">Dalugama Family Kitchen</span>
            </span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-6 lg:flex">
            <Link href="/" className="border-b-2 border-primary pb-1 text-sm font-bold text-primary">Home</Link>
            <Link href="/products" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Menu</Link>
            <Link href="/custom-order" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Custom Orders</Link>
            <Link href="/orders" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">My Orders</Link>
            <a href="#our-story" className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary">Our Story</a>
          </nav>

          <div className="flex items-center gap-2">
            <Link href="/cart" aria-label="Shopping cart" className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 transition-colors hover:bg-surface-container">
              <span className="material-symbols-outlined text-xl text-primary" aria-hidden="true">shopping_bag</span>
              <span className="hidden text-sm font-bold sm:inline">Cart</span>
            </Link>
            <details className="relative lg:hidden">
              <summary aria-label="Open menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full bg-surface-container-low">
                <span className="material-symbols-outlined" aria-hidden="true">menu</span>
              </summary>
              <nav aria-label="Mobile navigation" className="absolute right-0 top-12 flex w-56 flex-col gap-1 rounded-xl border border-outline-variant bg-white p-3 shadow-lg">
                <Link className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low" href="/">Home</Link>
                <Link className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low" href="/products">Menu</Link>
                <Link className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low" href="/custom-order">Custom Orders</Link>
                <Link className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low" href="/orders">My Orders</Link>
                <a className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low" href="#our-story">Our Story</a>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-16">
          <div className="flex flex-col items-start gap-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-secondary-container px-3.5 py-2 text-xs font-bold text-on-secondary-container sm:text-sm">
              <span className="material-symbols-outlined text-base" aria-hidden="true">eco</span>
              Freshly prepared with care
            </span>
            <h1 className="max-w-xl font-headline text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Real food, made like family.
            </h1>
            <p className="max-w-xl text-base leading-7 text-on-surface-variant sm:text-lg">
              From crispySri Lankan short eats and comforting rice dinner packs to creamy pastas, burgers and custom celebration cakes-every dish is cooked in small batches in our home kitchen with care,honest ingredients, and a lot of love.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link href="/products" className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-container">
                Order Now <span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_forward</span>
              </Link>
              <Link href="/custom-order" className="inline-flex items-center justify-center rounded-full border border-outline-variant bg-white px-7 py-3.5 text-sm font-bold text-primary transition-colors hover:bg-surface-container-low">
                Browse Menu
              </Link>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1 text-sm text-on-surface-variant">
              <span className="inline-flex items-center gap-2"><span className="material-symbols-outlined text-lg text-secondary" aria-hidden="true">verified</span>No account needed</span>
              <span className="inline-flex items-center gap-2"><span className="material-symbols-outlined text-lg text-secondary" aria-hidden="true">schedule</span>Owner-reviewed freshness</span>
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-md">
            <FoodImage
              src="https://lh3.googleusercontent.com/aida/ALJJyrBXVxZzDBzIBol7hEv_ZhWXMd7GHWgUB2LZVzdB0fCgg-Dibkk8SiGvE42LTGggaTIK8660Pp33Iy5EPJotZLZjTBewuu9nmg1jz0jpTCftvonmMhvivTjJ-O2BMV5P4d1Wd9FJvqpEkgJkQS0S158WDerOtuoM39fBushVSZR7LmhjpeYU1kWSwxCO4mmHOGexhfh8gfPfSo4cJnnpcDTW6PoQ0QbdOeU5Osug-5N7ZTtlWw7t"
              alt="A spread of homemade food on a family table"
              className="h-72 w-full object-cover sm:h-96 lg:h-[460px]"
            />
          </div>
        </section>

        <section className="border-y border-outline-variant/50 bg-surface-container-low py-12 lg:py-16">
          <div className="mx-auto flex max-w-7xl flex-col gap-7 px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-headline text-3xl font-bold sm:text-4xl">Popular Food Categories</h2>
                <p className="mt-2 text-sm text-on-surface-variant">Freshly cooked daily batches, ready for lunch, tea-time, or family dinner.</p>
              </div>
              <Link href="/products" className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-primary hover:underline">View full menu <span className="material-symbols-outlined text-lg" aria-hidden="true">arrow_forward</span></Link>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {categories.map((category) => (
                <Link key={category.title} href="/products" className="group flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-white shadow-sm transition-shadow hover:shadow-md">
                  <FoodImage src={category.image} alt={category.alt} className="h-44 w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                  <span className="flex flex-1 flex-col gap-1 p-4">
                    <span className="font-headline text-xl font-semibold text-on-surface">{category.title}</span>
                    <span className="text-sm leading-6 text-on-surface-variant">{category.description}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-headline text-3xl font-bold sm:text-4xl">Kitchen Favourites</h2>
              <p className="mt-2 text-sm text-on-surface-variant">Most loved by families across Kelaniya , Kiribathgoda, Dalugama.</p>
            </div>
            <Link href="/custom-order" className="inline-flex items-center gap-2 self-start rounded-full border border-outline-variant px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-surface-container-low sm:self-auto">
              <span className="material-symbols-outlined text-lg" aria-hidden="true">cake</span>
              Request a Custom Cake or Platter
            </Link>
          </div>
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {featuredProducts.map((product) => (
              <article key={product.name} className="flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-white shadow-sm">
                <Link href="/products" aria-label={`Browse ${product.name}`} className="block overflow-hidden">
                  <FoodImage src={product.image} alt={product.alt} className="h-52 w-full object-cover transition-transform duration-300 hover:scale-105 sm:h-56" />
                </Link>
                <div className="flex flex-1 flex-col p-5">
                  <Link href="/products" className="font-bold text-on-surface hover:text-primary">{product.name}</Link>
                  <p className="mt-2 flex-1 text-sm leading-6 text-on-surface-variant">{product.description}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="font-bold tabular-nums text-primary">LKR {product.price.toLocaleString("en-LK")}</span>
                    <span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">{product.availability}</span>
                  </div>
                  <Link href="/cart" className="mt-5 inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container">
                    <span className="material-symbols-outlined text-lg" aria-hidden="true">add_shopping_cart</span>
                    Add to Cart
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section id="our-story" className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-16">
          <div className="overflow-hidden rounded-2xl border border-outline-variant/50 shadow-sm">
            <FoodImage
              src="https://lh3.googleusercontent.com/aida/ALJJyrANRP7MZ3gOeG5Mz5JJ6dkCtShser7bP6Vab-kYIFpVXdG2uxbzvVcjGgOVnZPgL7L_vhSZ5a4708Xd4CJttW2N9RK7R0msUKCVbPRej6N3mOMIvTi7ReZl4Ki4Y4egAmNnGxcA6AydVtPbcs04jHmJFGWPK2XW7tchHtAVLhK3Htbq08h3idSxCCmwvDzMCuRVL-dhNA8uavdtORzbHITSugWjL6bYgROwHRdwvanVyia1XzglkEU"
              alt="Preparing homemade food in a family kitchen"
              className="h-72 w-full object-cover sm:h-96"
            />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">Our story</p>
            <h2 className="mt-2 font-headline text-3xl font-bold leading-tight sm:text-4xl">A family kitchen built on care, warmth, and honest Sri Lankan flavour.</h2>
            <p className="mt-4 text-base leading-7 text-on-surface-variant">
              What started as Hasi baking tea-time short eats and birthday cakes for neighbours in Dalugama has grown into a trusted local kitchen. We never pre-cook in bulk or use artificial preservatives—every order is personally reviewed by Hasi and prepared fresh for your table.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {values.map((value) => (
                <div key={value.title} className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4">
                  <span className="material-symbols-outlined mb-2 text-2xl text-primary" aria-hidden="true">{value.icon}</span>
                  <h3 className="text-sm font-bold">{value.title}</h3>
                  <p className="mt-1 text-xs leading-5 text-on-surface-variant">{value.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="gallery" className="bg-surface-container-low py-12 lg:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">Made in our kitchen</p>
              <h2 className="mt-2 font-headline text-3xl font-bold sm:text-4xl">Fresh From Our Kitchen</h2>
              <p className="mt-2 text-sm leading-6 text-on-surface-variant">A glimpse at recent snack platters, homemade burgers, toasted sandwiches, and custom celebration cakes.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              {galleryImages.map((image) => (
                <Link href="/products" key={image.alt} className="overflow-hidden rounded-xl border border-outline-variant/50 shadow-sm">
                  <FoodImage src={image.src} alt={image.alt} className="h-40 w-full object-cover transition-transform duration-300 hover:scale-105 sm:h-56" />
                </Link>
              ))}
            </div>
            <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-outline-variant/50 bg-background p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container"><span className="material-symbols-outlined" aria-hidden="true">local_shipping</span></span>
                <div>
                  <h3 className="font-headline text-xl font-semibold">Local Home Delivery Areas</h3>
                  <p className="mt-1 max-w-xl text-sm leading-6 text-on-surface-variant">We deliver warm and fresh right to your doorstep across our neighbouring towns.</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                {["Dalugama", "Kiribathgoda", "Kadawatha", "Kelaniya", "Makola"].map((area) => (
                  <span key={area} className="inline-flex items-center gap-2 rounded-full border border-outline-variant bg-white px-3 py-2"><span className="h-2 w-2 rounded-full bg-secondary" />{area}</span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-outline-variant/50 bg-surface-container-low py-12 lg:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-8 max-w-xl text-center">
              <h2 className="font-headline text-3xl font-bold sm:text-4xl">Loved by Neighbours</h2>
              <p className="mt-2 text-sm text-on-surface-variant">A few words from our community.</p>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {[
                "Freshly made favourites for tea time and family gatherings.",
                "A custom cake made with care for a special celebration.",
                "A comforting dinner pack, prepared just the way we like it.",
              ].map((review, index) => (
                <article key={review} className="flex flex-col justify-between gap-5 rounded-2xl border border-outline-variant/50 bg-white p-5 shadow-sm">
                  <p className="text-base leading-7 text-on-surface">“{review}”</p>
                  <div className="border-t border-outline-variant/50 pt-3">
                    <p className="text-sm font-bold">Sample customer feedback</p>
                    <p className="mt-1 text-xs text-tertiary">{["Short Eats Platter", "Custom Cake", "Dinner Packs"][index]}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer id="contact" className="bg-[#32302A] py-10 text-[#F5F0E6]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
          <div>
            <h2 className="font-headline text-2xl font-semibold">Hasi&apos;s Home Made</h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-white/75">Real food, made like family. Freshly prepared Sri Lankan short eats, dinner packs, pasta, and custom cakes.</p>
          </div>
          <div>
            <h3 className="text-sm font-bold">Explore</h3>
            <div className="mt-3 flex flex-col items-start gap-2 text-sm text-white/75">
              <Link className="hover:text-white" href="/products">Product Catalogue</Link>
              <Link className="hover:text-white" href="/custom-order">Custom Food Orders</Link>
              <Link className="hover:text-white" href="/orders">View Quotation</Link>
              <Link className="hover:text-white" href="/orders">Track Your Order</Link>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold">Delivery Areas</h3>
            <p className="mt-3 text-sm leading-6 text-white/75">Dalugama · Kiribathgoda · Kadawatha · Kelaniya · Makola</p>
            <p className="mt-2 text-sm leading-6 text-white/75">Open Daily: 8:30 AM – 8:30 PM</p>
          </div>
          <div>
            <h3 className="text-sm font-bold">Get in touch</h3>
            <div className="mt-3 space-y-2 text-sm leading-6 text-white/75">
              <p className="tabular-nums">+94 77 458 9210</p>
              <p>hello@hasishomemade.lk</p>
              <p>No. 42, Temple Road, Dalugama, Kelaniya</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
