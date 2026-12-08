"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  createAdminProduct,
  deleteAdminProduct,
  getAdminProducts,
  importStarterCatalogue,
  starterCataloguePayloads,
  uploadAdminProductImage,
  updateAdminProduct,
} from "@/lib/api/products";
import { catalogueProducts } from "@/data/catalogue-products";
import { formatLKR } from "@/lib/utils/currency";
import type { AdminProduct, ProductPayload } from "@/types/product";

interface ProductFormState {
  name: string;
  slug: string;
  category: string;
  unit: string;
  sellingPrice: string;
  estimatedCost: string;
  description: string;
  imageUrl: string;
  isAvailable: boolean;
  isCustomizable: boolean;
}

const emptyForm: ProductFormState = {
  name: "", slug: "", category: "Short Eats", unit: "piece", sellingPrice: "",
  estimatedCost: "", description: "", imageUrl: "", isAvailable: true,
  isCustomizable: false,
};

const categoryOptions = [
  "Short Eats",
  "Dinner Packs",
  "Pasta",
  "Burgers",
  "Sandwiches",
  "Snack Platters",
  "Cakes",
];
const unitOptions = [
  { label: "Piece", value: "piece" },
  { label: "Pack", value: "pack" },
  { label: "Portion", value: "portion" },
  { label: "100 g", value: "100 g" },
  { label: "Kilogram (kg)", value: "kg" },
  { label: "Litre", value: "litre" },
];

const fieldClass = "mt-1 min-h-11 w-full rounded-lg border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface outline-none transition-colors focus:border-primary focus-visible:ring-2 focus-visible:ring-primary";

function toFormState(product: AdminProduct): ProductFormState {
  return {
    name: product.name,
    slug: product.slug,
    category: product.category,
    unit: product.unit,
    sellingPrice: String(product.sellingPrice),
    estimatedCost: String(product.estimatedCost),
    description: product.description ?? "",
    imageUrl: product.imageUrl ?? "",
    isAvailable: product.isAvailable,
    isCustomizable: product.isCustomizable,
  };
}

function toPayload(form: ProductFormState): ProductPayload {
  return {
    name: form.name.trim(),
    slug: form.slug.trim() || undefined,
    category: form.category.trim(),
    unit: form.unit.trim() || "unit",
    sellingPrice: Number(form.sellingPrice),
    estimatedCost: form.estimatedCost === "" ? 0 : Number(form.estimatedCost),
    description: form.description.trim() || null,
    imageUrl: form.imageUrl.trim() || null,
    isAvailable: form.isAvailable,
    isCustomizable: form.isCustomizable,
  };
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function AdminProductManager() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [form, setForm] = useState<ProductFormState>(emptyForm);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminProduct | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");
  const selectedCategoryOption = categoryOptions.includes(form.category)
    ? form.category
    : "Others";
  const selectedUnitOption = form.unit.toLowerCase() === "unit"
    ? "piece"
    : unitOptions.find((option) => option.value.toLowerCase() === form.unit.toLowerCase())?.value ?? "Others";

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setProducts(await getAdminProducts());
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Start the initial authenticated product load after the component mounts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadProducts();
  }, [loadProducts]);

  const categories = useMemo(
    () => [...new Set(products.map((product) => product.category))].sort((a, b) => a.localeCompare(b)),
    [products],
  );

  const categoryTabs = useMemo(() => {
    const menuCategories = [
      "Burgers",
      "Cakes",
      "Cupcakes",
      "Dinner Packs",
      "Pasta",
      "Pizza",
      "Sandwiches",
      "Short Eats",
      "Snack Platters",
    ];
    const represented = new Set(menuCategories);
    return [
      { label: "All", categories: [], count: products.length },
      ...menuCategories.map((category) => ({
        label: category,
        categories: [category],
        count: products.filter((product) => product.category === category).length,
      })),
      ...categories
        .filter((category) => !represented.has(category))
        .map((category) => ({ label: category, categories: [category], count: products.filter((product) => product.category === category).length })),
    ];
  }, [categories, products]);

  const visibleProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    return products.filter((product) => {
      const activeTab = categoryTabs.find((tab) => tab.label === categoryFilter);
      const matchesCategory = categoryFilter === "All" || Boolean(activeTab?.categories.includes(product.category));
      const matchesSearch = !query || `${product.name} ${product.category} ${product.slug}`.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }, [categoryFilter, categoryTabs, products, search]);

  function openCreateForm() {
    setEditingProduct(null);
    setForm(emptyForm);
    clearImageSelection();
    setFormError("");
    setNotice("");
    setIsFormOpen(true);
  }

  function openEditForm(product: AdminProduct) {
    setEditingProduct(product);
    setForm(toFormState(product));
    clearImageSelection();
    setFormError("");
    setNotice("");
    setIsFormOpen(true);
  }

  function clearImageSelection() {
    if (imagePreviewUrl.startsWith("blob:")) URL.revokeObjectURL(imagePreviewUrl);
    setSelectedImage(null);
    setImagePreviewUrl("");
  }

  function closeProductForm() {
    if (busy) return;
    clearImageSelection();
    setIsFormOpen(false);
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setNotice("");
    if (!form.name.trim() || !form.category.trim()) {
      setFormError("Product name and category are required.");
      return;
    }
    if (form.sellingPrice === "" || !Number.isFinite(Number(form.sellingPrice)) || Number(form.sellingPrice) < 0) {
      setFormError("Enter a valid selling price.");
      return;
    }
    if (form.estimatedCost !== "" && (!Number.isFinite(Number(form.estimatedCost)) || Number(form.estimatedCost) < 0)) {
      setFormError("Enter a valid estimated cost.");
      return;
    }
    if (selectedImage && (!selectedImage.type.startsWith("image/") || selectedImage.size > 5 * 1024 * 1024)) {
      setFormError("Choose an image smaller than 5 MB.");
      return;
    }

    setBusy(true);
    try {
      const uploadedImageUrl = selectedImage ? await uploadAdminProductImage(selectedImage) : undefined;
      const payload = { ...toPayload(form), ...(uploadedImageUrl ? { imageUrl: uploadedImageUrl } : {}) };
      if (editingProduct) {
        await updateAdminProduct(editingProduct.id, payload);
        setNotice(`${form.name.trim()} was updated.`);
      } else {
        await createAdminProduct(payload);
        setNotice(`${form.name.trim()} was added to the catalogue.`);
      }
      clearImageSelection();
      setIsFormOpen(false);
      await loadProducts();
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusy(true);
    setLoadError("");
    setNotice("");
    try {
      await deleteAdminProduct(deleteTarget.id);
      setNotice(`${deleteTarget.name} was removed from the catalogue.`);
      setDeleteTarget(null);
      await loadProducts();
    } catch (error) {
      setLoadError(errorMessage(error));
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  }

  async function importStarterMenu() {
    setImporting(true);
    setLoadError("");
    setNotice("");
    try {
      const productsToImport = starterCataloguePayloads(catalogueProducts);
      const result = await importStarterCatalogue(productsToImport);
      setNotice(`${result.created} products imported from the supplied menu. Existing products were kept.`);
      await loadProducts();
    } catch (error) {
      setLoadError(errorMessage(error));
    } finally {
      setImporting(false);
    }
  }

  return (
    <main className="min-h-screen min-w-0 bg-surface text-on-surface">
      <header className="sticky top-0 z-20 flex min-h-16 flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-outline-variant/50 bg-surface/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-8">
        <div>
          <h1 className="font-headline text-2xl font-bold">Product Management</h1>
          <p className="mt-0.5 text-sm text-on-surface-variant">Manage products shown in the customer menu.</p>
        </div>
        <div className="flex shrink-0 flex-wrap justify-end gap-2">
          <button type="button" onClick={() => void importStarterMenu()} disabled={importing} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-2 text-sm font-bold text-on-surface transition hover:bg-surface-container-low disabled:opacity-60">
            <span className="material-symbols-outlined text-lg" aria-hidden="true">{importing ? "progress_activity" : "playlist_add"}</span>{importing ? "Importing menu..." : "Import Supplied Menu"}
          </button>
          <button type="button" onClick={openCreateForm} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-bold text-white transition hover:bg-primary-container focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
            <span className="material-symbols-outlined text-lg" aria-hidden="true">add</span>Add New Product
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
        {notice && <p role="status" className="rounded-lg border border-secondary/30 bg-secondary-container/50 px-4 py-3 text-sm font-semibold text-secondary">{notice}</p>}
        {loadError && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-error/30 bg-error-container/50 px-4 py-3 text-sm text-error"><span>{loadError}</span><button type="button" onClick={() => void loadProducts()} className="font-bold underline">Try again</button></div>}

        <section aria-label="Filter products" className="flex flex-col justify-between gap-4 rounded-xl border border-outline-variant/40 bg-surface-container-low p-3 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
            {categoryTabs.map((tab) => <button key={tab.label} type="button" onClick={() => setCategoryFilter(tab.label)} aria-pressed={categoryFilter === tab.label} className={`shrink-0 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${categoryFilter === tab.label ? "bg-primary text-white" : "bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container"}`}>{tab.label === "All" ? `All (${tab.count})` : tab.label}</button>)}
          </div>
          <label className="relative flex w-full shrink-0 items-center sm:w-72">
            <span className="material-symbols-outlined absolute left-3.5 text-lg text-on-surface-variant" aria-hidden="true">search</span>
            <span className="sr-only">Filter menu items</span>
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Filter menu items..." className="min-h-10 w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-2 pl-10 pr-4 text-sm outline-none transition focus:border-primary focus:ring-1 focus:ring-primary" />
          </label>
        </section>

        <section aria-label="Product list" className="overflow-hidden rounded-xl border border-outline-variant/40 bg-surface-container-lowest shadow-sm">
          <div className="sr-only"><h2>Menu products</h2>{loading ? "Loading products" : `${visibleProducts.length} products`}</div>

          {loading ? <div className="p-12 text-center text-sm text-on-surface-variant">Loading catalogue...</div> : visibleProducts.length === 0 ? (
            <div className="p-12 text-center"><span className="material-symbols-outlined text-4xl text-tertiary" aria-hidden="true">restaurant_menu</span><h3 className="mt-3 font-headline text-xl font-bold">No products found</h3><p className="mt-1 text-sm text-on-surface-variant">Try a different search, or add a product to the catalogue.</p><button type="button" onClick={openCreateForm} className="mt-4 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-white hover:bg-primary-container">Add product</button></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] border-collapse text-left">
                <thead className="border-b border-outline-variant/50 bg-surface-container-low text-xs uppercase tracking-wider text-on-surface-variant"><tr><th className="px-5 py-3 font-bold">Product</th><th className="px-4 py-3 font-bold">Category</th><th className="px-4 py-3 font-bold">Price (LKR)</th><th className="px-4 py-3 font-bold">Availability</th><th className="px-5 py-3 text-right font-bold">Actions</th></tr></thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {visibleProducts.map((product) => (
                    <tr key={product.id} className="transition-colors hover:bg-surface-container-low/60">
                      <td className="px-5 py-3"><div className="flex min-w-64 items-center gap-3"><ProductThumbnail product={product} /><div className="min-w-0"><p className="truncate text-sm font-semibold leading-5">{product.name}</p><p className="mt-0.5 truncate text-xs leading-4 text-on-surface-variant">{product.isCustomizable ? "Made to order" : product.description || product.unit}</p></div></div></td>
                      <td className="px-4 py-3 text-sm">{product.category}</td>
                      <td className="px-4 py-3 text-sm font-semibold tabular-nums">{formatLKR(product.sellingPrice)}</td>
                      <td className="px-4 py-3"><span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${!product.isAvailable ? "bg-surface-variant text-on-surface-variant" : product.isCustomizable ? "bg-surface-variant text-on-surface-variant" : "bg-secondary-container text-on-secondary-container"}`}>{!product.isAvailable ? "Unavailable" : product.isCustomizable ? "Made to Order" : "Available Today"}</span></td>
                      <td className="px-5 py-3 text-right"><div className="inline-flex items-center gap-1"><button type="button" onClick={() => openEditForm(product)} aria-label={`Edit ${product.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-surface-container-low hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"><span className="material-symbols-outlined text-lg" aria-hidden="true">edit</span></button><button type="button" onClick={() => setDeleteTarget(product)} aria-label={`Delete ${product.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-on-surface-variant transition hover:bg-error-container hover:text-on-error-container focus-visible:outline-2 focus-visible:outline-error"><span className="material-symbols-outlined text-lg" aria-hidden="true">delete</span></button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) closeProductForm(); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="product-form-heading" className="max-h-[95dvh] w-full max-w-3xl overflow-y-auto rounded-t-2xl border border-outline-variant/60 bg-surface-container-lowest p-5 shadow-xl sm:rounded-2xl sm:p-7">
            <div className="flex items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.14em] text-tertiary">Catalogue details</p><h2 id="product-form-heading" className="mt-1 font-headline text-2xl font-bold">{editingProduct ? "Edit product" : "Add product"}</h2></div><button type="button" onClick={closeProductForm} disabled={busy} aria-label="Close product form" className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container disabled:opacity-50"><span className="material-symbols-outlined" aria-hidden="true">close</span></button></div>
            <form className="mt-6 space-y-5" onSubmit={(event) => void submitForm(event)}>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Product name" required><input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Fish Cutlets" className={fieldClass} /></Field>
                <Field label="Category" required>
                  <select
                    required
                    value={selectedCategoryOption}
                    onChange={(event) => {
                      const category = event.target.value;
                      setForm({
                        ...form,
                        category: category === "Others"
                          ? (categoryOptions.includes(form.category) ? "" : form.category)
                          : category,
                      });
                    }}
                    className={fieldClass}
                  >
                    {categoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}
                    <option value="Others">Others</option>
                  </select>
                  {selectedCategoryOption === "Others" && (
                    <input
                      required
                      maxLength={60}
                      value={form.category}
                      onChange={(event) => setForm({ ...form, category: event.target.value })}
                      placeholder="Enter another category"
                      className={fieldClass}
                    />
                  )}
                </Field>
                <Field label="Selling price (LKR)" required><input required type="number" min="0" step="0.01" value={form.sellingPrice} onChange={(event) => setForm({ ...form, sellingPrice: event.target.value })} placeholder="0.00" className={fieldClass} /></Field>
                <Field label="Estimated cost (LKR)"><input type="number" min="0" step="0.01" value={form.estimatedCost} onChange={(event) => setForm({ ...form, estimatedCost: event.target.value })} placeholder="Optional" className={fieldClass} /></Field>
                <Field label="Unit">
                  <select
                    value={selectedUnitOption}
                    onChange={(event) => setForm({ ...form, unit: event.target.value === "Others" ? "" : event.target.value })}
                    className={fieldClass}
                  >
                    {unitOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    <option value="Others">Others</option>
                  </select>
                  {selectedUnitOption === "Others" && (
                    <input
                      required
                      maxLength={30}
                      value={form.unit}
                      onChange={(event) => setForm({ ...form, unit: event.target.value })}
                      placeholder="e.g. dozen, tray, 10-piece pack"
                      className={fieldClass}
                    />
                  )}
                </Field>
              </div>
              <Field label="Description"><textarea rows={3} maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Short description for the customer menu" className={`${fieldClass} resize-y`} /></Field>
              <Field label="Product image"><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => { const file = event.target.files?.[0] ?? null; if (imagePreviewUrl.startsWith("blob:")) URL.revokeObjectURL(imagePreviewUrl); setSelectedImage(file); setImagePreviewUrl(file ? URL.createObjectURL(file) : ""); setFormError(""); }} className={`${fieldClass} file:mr-3 file:rounded-md file:border-0 file:bg-secondary-container file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-on-secondary-container`} /><span className="mt-1 block text-xs font-normal text-on-surface-variant">Choose a JPEG, PNG, WebP, or GIF image (up to 5 MB). Or enter an existing image URL below.</span></Field>
              <Field label="Existing image URL (optional)"><input maxLength={500} value={form.imageUrl} onChange={(event) => setForm({ ...form, imageUrl: event.target.value })} placeholder="https://... or /products/fish-cutlets.jpeg" className={fieldClass} /></Field>
              {(imagePreviewUrl || form.imageUrl.trim()) && <div className="flex items-center gap-3 rounded-lg border border-outline-variant/50 bg-surface-container-low p-3"><div className="h-16 w-16 overflow-hidden rounded-md"><ProductPreview src={imagePreviewUrl || form.imageUrl.trim()} alt={form.name || "Product image preview"} /></div><span className="text-sm text-on-surface-variant">{selectedImage ? `Selected: ${selectedImage.name}` : "Current image"}</span>{selectedImage && <button type="button" onClick={() => clearImageSelection()} className="ml-auto text-sm font-semibold text-primary">Remove</button>}</div>}
              <div className="flex flex-wrap gap-5 rounded-lg bg-surface-container-low p-4"><label className="inline-flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.isAvailable} onChange={(event) => setForm({ ...form, isAvailable: event.target.checked })} className="h-4 w-4 accent-primary" />Available for orders</label><label className="inline-flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={form.isCustomizable} onChange={(event) => setForm({ ...form, isCustomizable: event.target.checked })} className="h-4 w-4 accent-primary" />Made to order / customisable</label></div>
              {formError && <p role="alert" className="rounded-lg bg-error-container/60 px-3 py-2.5 text-sm text-error">{formError}</p>}
              <div className="flex flex-col-reverse gap-3 border-t border-outline-variant/50 pt-4 sm:flex-row sm:justify-end"><button type="button" disabled={busy} onClick={closeProductForm} className="min-h-11 rounded-full border border-outline-variant bg-surface-container-low px-5 py-2.5 text-sm font-bold text-on-surface-variant transition-colors hover:bg-surface-container disabled:opacity-50">Cancel</button><button type="submit" disabled={busy} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-primary-container disabled:cursor-wait disabled:opacity-60"><span className="material-symbols-outlined text-lg" aria-hidden="true">{busy ? "progress_activity" : "save"}</span>{busy ? selectedImage ? "Uploading image..." : "Saving..." : editingProduct ? "Save changes" : "Add product"}</button></div>
            </form>
          </section>
        </div>
      )}

      {deleteTarget && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"><section role="alertdialog" aria-modal="true" aria-labelledby="delete-product-heading" className="w-full max-w-md rounded-2xl bg-surface-container-lowest p-6 shadow-xl"><div className="flex h-14 w-14 items-center justify-center rounded-full bg-error-container text-error"><span className="material-symbols-outlined block text-2xl leading-none" aria-hidden="true">delete</span></div><h2 id="delete-product-heading" className="mt-4 font-headline text-xl font-bold">Remove this product?</h2><p className="mt-2 text-sm leading-6 text-on-surface-variant">{deleteTarget.name} will no longer appear in the customer catalogue. Existing order records are kept.</p><div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" disabled={busy} onClick={() => setDeleteTarget(null)} className="min-h-10 rounded-lg border border-outline-variant px-4 py-2 text-sm font-bold hover:bg-surface-container-low">Keep product</button><button type="button" disabled={busy} onClick={() => void confirmDelete()} className="min-h-10 rounded-lg bg-error px-4 py-2 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50">{busy ? "Removing..." : "Remove product"}</button></div></section></div>}
    </main>
  );
}

function Field({ children, label, required = false }: { children: ReactNode; label: string; required?: boolean }) {
  return <label className="block text-sm font-bold text-on-surface-variant">{label}{required && <span className="ml-1 text-error" aria-hidden="true">*</span>}{children}</label>;
}

function ProductThumbnail({ product }: { product: AdminProduct }) {
  return <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-surface-container-low text-primary/70">{product.imageUrl ? <ProductPreview src={product.imageUrl} alt="" /> : <span className="material-symbols-outlined" aria-hidden="true">bakery_dining</span>}</div>;
}

/* eslint-disable @next/next/no-img-element */
function ProductPreview({ src, alt }: { src: string; alt: string }) {
  return <img src={src} alt={alt} className="h-full w-full object-cover" />;
}
