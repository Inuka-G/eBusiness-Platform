import Image from "next/image";
import Link from "next/link";
import CartLink from "@/components/cart/CartLink";
import KitchenFavourites from "@/components/customer/KitchenFavourites";

const categories = [
  {
    title: "Short Eats & Pastries",
    href: "/products?category=Short%20Eats",
    description: "Cutlets, rolls, patties & savoury puffs",
    image: "/products/short-eats-platter.jpeg",
    alt: "Golden Sri Lankan fish cutlets, rolls, and patties",
  },
  {
    title: "Dinner Packs",
    href: "/products?category=Dinner%20Packs",
    description: "Hearty rice, curries & home-cooked sides",
    image: "/products/string-hopper-pack.jpg",
    alt: "A home-cooked dinner pack served with curry",
  },
  {
    title: "Pasta, Burgers & Sandwiches",
    href: "/products?category=Pasta",
    description: "Creamy pasta bakes, brioche burgers & clubs",
    image: "/products/creamy-chicken-pasta.jpeg",
    alt: "Creamy chicken pasta freshly prepared in a home kitchen",
  },
  {
    title: "Customised Cakes & Platters",
    href: "/products?category=Cakes",
    description: "Made-to-order celebration cakes & party trays",
    image: "/products/red-velvet-cake.jpeg",
    alt: "A decorated celebration cake",
  },
];

const galleryImages = [
  {
    src: "/products/short-eats-platter.jpeg",
    alt: "Homemade party snack platter",
  },
  {
    src: "/products/burger.jpeg",
    alt: "Homemade chicken burger",
  },
  {
    src: "/products/rainbow-sandwich-platter.jpeg",
    alt: "Rainbow vegetable sandwiches from Hasi's Home Made",
  },
  { src: "/products/red-velvet-cake.jpeg", alt: "Red velvet celebration cake" },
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
  src?: string;
  alt: string;
  className: string;
}) {
  if (!src) {
    return (
      <div
        className={`flex items-center justify-center bg-surface-container text-primary/50 ${className}`}
        role="img"
        aria-label={alt}
      >
        <span className="material-symbols-outlined text-5xl" aria-hidden="true">
          restaurant
        </span>
      </div>
    );
  }

  return (
    <Image src={src} alt={alt} className={className} width={1200} height={900} />
  );
}

export default function Home() {
  return (
    <div className="customer-theme min-h-screen bg-surface text-on-surface">
      <header className="sticky top-0 z-30 border-b border-outline-variant/60 bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2"
            aria-label="Hasi's Home Made home"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <span className="material-symbols-outlined" aria-hidden="true">
                bakery_dining
              </span>
            </span>
            <span className="flex flex-col">
              <span className="font-headline text-xl font-semibold leading-none">
                Hasi&apos;s Home Made
              </span>
              <span className="mt-1 text-xs text-tertiary">
                Dalugama Family Kitchen
              </span>
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-6 lg:flex"
          >
            <Link
              href="/"
              className="border-b-2 border-primary pb-1 text-sm font-bold text-primary"
            >
              Home
            </Link>
            <Link
              href="/products"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              Menu
            </Link>
            <Link
              href="/custom-order"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              Custom Orders
            </Link>
            <Link
              href="/orders"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              My Orders
            </Link>
            <a
              href="#our-story"
              className="text-sm font-bold text-on-surface-variant transition-colors hover:text-primary"
            >
              Our Story
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <CartLink />
            <Link
              href="/login"
              className="hidden rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container sm:inline-flex"
            >
              Account
            </Link>
            <details className="relative lg:hidden">
              <summary
                aria-label="Open menu"
                className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full bg-surface-container-low"
              >
                <span className="material-symbols-outlined" aria-hidden="true">
                  menu
                </span>
              </summary>
              <nav
                aria-label="Mobile navigation"
                className="absolute right-0 top-12 flex w-56 flex-col gap-1 rounded-xl border border-outline-variant bg-white p-3 shadow-lg"
              >
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/"
                >
                  Home
                </Link>
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/products"
                >
                  Menu
                </Link>
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/custom-order"
                >
                  Custom Orders
                </Link>
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/orders"
                >
                  My Orders
                </Link>
                <a
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="#our-story"
                >
                  Our Story
                </a>
                <Link
                  className="rounded-lg px-3 py-2 text-sm hover:bg-surface-container-low"
                  href="/login"
                >
                  Account
                </Link>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-16">
          <div className="flex flex-col items-start gap-6">
            <h1 className="hero-title-gradient max-w-xl font-headline text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
              Real food, made like family.
            </h1>
            <p className="max-w-xl text-base leading-7 text-on-surface-variant sm:text-lg">
              From crispy Sri Lankan short eats and comforting rice dinner packs
              to creamy pastas, burgers and custom celebration cakes — every
              dish is cooked in small batches in our home kitchen with care,
              honest ingredients, and a lot of love.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/products"
                className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-7 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-primary-container"
              >
                Order Now{" "}
                <span
                  className="material-symbols-outlined text-lg"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </Link>
              <Link
                href="/custom-order"
                className="inline-flex items-center justify-center rounded-full border border-outline-variant bg-white px-7 py-3.5 text-sm font-bold text-primary transition-colors hover:bg-surface-container-low"
              >
                Custom Orders
              </Link>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1 text-sm text-on-surface-variant">
              <span className="inline-flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-lg text-secondary"
                  aria-hidden="true"
                >
                  verified
                </span>
                No account needed
              </span>
              <span className="inline-flex items-center gap-2">
                <span
                  className="material-symbols-outlined text-lg text-secondary"
                  aria-hidden="true"
                >
                  schedule
                </span>
                Owner-reviewed freshness
              </span>
            </div>
          </div>
          <div className="overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-md">
            <FoodImage
              src="/images/home11.png"
              alt="A spread of homemade food on a family table"
              className="h-72 w-full object-cover sm:h-96 lg:h-[460px]"
            />
          </div>
        </section>

        <section className="border-y border-outline-variant/50 bg-surface-container-low py-12 lg:py-16">
          <div className="mx-auto flex max-w-7xl flex-col gap-7 px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h2 className="font-headline text-3xl font-bold sm:text-4xl">
                  Popular Food Categories
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant">
                  Freshly cooked daily batches, ready for lunch, tea-time, or
                  family dinner.
                </p>
              </div>
              <Link
                href="/products"
                className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-primary hover:underline"
              >
                View full menu{" "}
                <span
                  className="material-symbols-outlined text-lg"
                  aria-hidden="true"
                >
                  arrow_forward
                </span>
              </Link>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {categories.map((category) => (
                <Link
                  key={category.title}
                  href={category.href}
                  className="group flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/50 bg-white shadow-sm transition-shadow hover:shadow-md"
                >
                  <FoodImage
                    src={category.image}
                    alt={category.alt}
                    className="h-44 w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <span className="flex flex-1 flex-col gap-1 p-4">
                    <span className="font-headline text-xl font-semibold text-on-surface">
                      {category.title}
                    </span>
                    <span className="text-sm leading-6 text-on-surface-variant">
                      {category.description}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-headline text-3xl font-bold sm:text-4xl">
                Kitchen Favourites
              </h2>
              <p className="mt-2 text-sm text-on-surface-variant">
                Most loved by families across Kelaniya, Kiribathgoda, Dalugama.
              </p>
            </div>
            <Link
              href="/custom-order"
              className="inline-flex items-center gap-2 self-start rounded-full border border-outline-variant px-4 py-2.5 text-sm font-bold text-primary transition-colors hover:bg-surface-container-low sm:self-auto"
            >
              <span
                className="material-symbols-outlined text-lg"
                aria-hidden="true"
              >
                cake
              </span>
              Request a Custom Cake or Platter
            </Link>
          </div>
          <KitchenFavourites />
        </section>

        <section
          id="our-story"
          className="mx-auto grid max-w-7xl items-center gap-8 px-4 py-12 sm:px-6 lg:grid-cols-2 lg:gap-12 lg:px-8 lg:py-16"
        >
          <div className="overflow-hidden rounded-2xl border border-outline-variant/50 shadow-sm">
            <FoodImage
              src="/images/home-baker.png"
              alt="Preparing homemade food in a family kitchen"
              className="h-72 w-full object-cover sm:h-96"
            />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">
              Our story
            </p>
            <h2 className="mt-2 font-headline text-3xl font-bold leading-tight sm:text-4xl">
              A family kitchen built on care, warmth, and honest Sri Lankan
              flavour.
            </h2>
            <p className="mt-4 text-base leading-7 text-on-surface-variant">
              What started as Hasi baking tea-time short eats and birthday cakes
              for neighbours in Dalugama has grown into a trusted local kitchen.
              We never pre-cook in bulk or use artificial preservatives — every
              order is personally reviewed by Hasi and prepared fresh for your
              table.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {values.map((value) => (
                <div
                  key={value.title}
                  className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4"
                >
                  <span
                    className="material-symbols-outlined mb-2 text-2xl text-primary"
                    aria-hidden="true"
                  >
                    {value.icon}
                  </span>
                  <h3 className="text-sm font-bold">{value.title}</h3>
                  <p className="mt-1 text-xs leading-5 text-on-surface-variant">
                    {value.description}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="gallery" className="bg-surface-container-low py-12 lg:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-8 max-w-2xl text-center">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-tertiary">
                Made in our kitchen
              </p>
              <h2 className="mt-2 font-headline text-3xl font-bold sm:text-4xl">
                Fresh From Our Kitchen
              </h2>
              <p className="mt-2 text-sm leading-6 text-on-surface-variant">
                A glimpse at recent snack platters, homemade burgers, toasted
                sandwiches, and custom celebration cakes.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
              {galleryImages.map((image) => (
                <Link
                  href="/products"
                  key={image.alt}
                  className="overflow-hidden rounded-xl border border-outline-variant/50 shadow-sm"
                >
                  <FoodImage
                    src={image.src}
                    alt={image.alt}
                    className="h-40 w-full object-cover transition-transform duration-300 hover:scale-105 sm:h-56"
                  />
                </Link>
              ))}
            </div>
            <div className="mt-8 flex flex-col gap-4 rounded-2xl border border-outline-variant/50 bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary-container text-on-secondary-container">
                  <span
                    className="delivery-truck-glide material-symbols-outlined"
                    aria-hidden="true"
                  >
                    local_shipping
                  </span>
                </span>
                <div>
                  <h3 className="font-headline text-xl font-semibold">
                    Local Home Delivery Areas
                  </h3>
                  <p className="mt-1 max-w-xl text-sm leading-6 text-on-surface-variant">
                    We deliver warm and fresh right to your doorstep across our
                    neighbouring towns.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                {[
                  "Dalugama",
                  "Kiribathgoda",
                  "Kadawatha",
                  "Kelaniya",
                  "Makola",
                ].map((area, index) => (
                  <span
                    key={area}
                    className="group inline-flex items-center gap-2 rounded-full border border-outline-variant bg-white px-3 py-2 transition-all duration-200 hover:-translate-y-0.5 hover:border-secondary/60 hover:shadow-sm"
                  >
                    <span
                      className="delivery-area-dot h-2 w-2 rounded-full bg-secondary transition-transform duration-200 group-hover:scale-125"
                      style={{ animationDelay: `${index * 220}ms` }}
                    />
                    {area}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="border-t border-outline-variant/50 bg-surface-container-low py-12 lg:py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto mb-8 max-w-xl text-center">
              <h2 className="font-headline text-3xl font-bold sm:text-4xl">
                Loved by Neighbours
              </h2>
              <p className="mt-2 text-sm text-on-surface-variant">
                Kind words from families around our neighbourhood.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {[
                "The short eats were fresh and tasty, and everyone enjoyed them at our family tea.",
                "Hasi made a lovely cake for our celebration and helped us choose a design that suited the occasion.",
                "The dinner pack was generous and well prepared. It made planning a family meal easy.",
              ].map((review, index) => (
                <article
                  key={review}
                  className="flex min-h-56 flex-col justify-between gap-5 rounded-2xl border border-outline-variant/50 bg-white p-6 shadow-sm transition-shadow hover:shadow-md"
                >
                  <p className="text-base leading-7 text-on-surface">
                    “{review}”
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant/50 pt-3">
                    <div>
                      <p className="text-sm font-bold">{["Kasaun Perera", "Heshi Dias", "Shevan Yenuk"][index]}</p>
                      <p className="mt-1 text-xs text-tertiary">
                        {["Kiribathgoda", "Dalugama", "Kadawatha"][index]}
                      </p>
                    </div>
                    <span className="rounded-full bg-surface-container-low px-3 py-1 text-xs font-semibold text-tertiary">
                      {["Short Eats Platter", "Custom Cake", "Dinner Packs"][index]}
                    </span>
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
            <h2 className="font-headline text-2xl font-semibold">
              Hasi&apos;s Home Made
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-6 text-white/75">
              Real food, made like family. Freshly prepared Sri Lankan short
              eats, dinner packs, pasta, and custom cakes.
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold">Explore</h3>
            <div className="mt-3 flex flex-col items-start gap-2 text-sm text-white/75">
              <Link className="hover:text-white" href="/products">
                Product Catalogue
              </Link>
              <Link className="hover:text-white" href="/custom-order">
                Custom Food Orders
              </Link>
              <Link className="hover:text-white" href="/orders">
                View Quotation
              </Link>
              <Link className="hover:text-white" href="/orders">
                Track Your Order
              </Link>
            </div>
          </div>
          <div>
            <h3 className="text-sm font-bold">Delivery Areas</h3>
            <p className="mt-3 text-sm leading-6 text-white/75">
              Dalugama · Kiribathgoda · Kadawatha · Kelaniya · Makola
            </p>
            <p className="mt-2 text-sm leading-6 text-white/75">
              Open Daily: 8:30 AM – 8:30 PM
            </p>
          </div>
          <div>
            <h3 className="text-sm font-bold">Get in touch</h3>
            <div className="mt-3 space-y-2 text-sm leading-6 text-white/75">
              <p className="tabular-nums"><a href="tel:+94774589210" className="transition-colors hover:text-white hover:underline">+94 77 458 9210</a></p>
              <p><a href="mailto:hello@hasishomemade.lk" className="transition-colors hover:text-white hover:underline">hello@hasishomemade.lk</a></p>
              <p>No. 42, Temple Road, Dalugama, Kelaniya</p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
