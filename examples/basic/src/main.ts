import {
	getEntitlements,
	getProducts,
	getSubscriptionStatus,
	isSupported,
	manageSubscriptions,
	onPurchaseUpdated,
	type Product,
	purchase,
	restorePurchases,
} from '@spicavi/tauri-plugin-purchases';

const PRODUCT_IDS = [
	'com.example.purchases.plus.yearly',
	'com.example.purchases.plus.monthly',
	'com.example.purchases.nightingales',
];

const PERIODS: Record<string, string> = {
	P1W: 'week',
	P7D: 'week',
	P1M: 'month',
	P1Y: 'year',
};

function element(id: string): HTMLElement {
	const found = document.getElementById(id);
	if (!found) throw new Error(`missing #${id}`);
	return found;
}

function log(name: string, value: unknown, error = false): void {
	const line = document.createElement('li');
	line.textContent = `${name}: ${error ? String(value) : JSON.stringify(value)}`;
	line.classList.toggle('error', error);
	element('log').prepend(line);
}

/** Run one plugin call and log its result or rejection. */
async function run<T>(name: string, call: () => Promise<T>): Promise<T | undefined> {
	try {
		const result = await call();
		// A real app sends `jws` to its server; here it would only flood the log.
		log(name, JSON.parse(JSON.stringify(result ?? 'ok', (key, value) =>
			key === 'jws' ? `${String(value).slice(0, 12)}…` : value,
		)));
		return result;
	} catch (error) {
		log(name, error, true);
		return undefined;
	}
}

/** Promise a trial only when this account can still redeem it. */
function trialLabel(product: Product): string | undefined {
	const offer = product.subscription?.introOffer;
	if (!product.subscription?.introEligible || offer?.paymentMode !== 'freeTrial')
		return undefined;
	return `First ${PERIODS[offer.period] ?? offer.period} free`;
}

let products: Product[] = [];
let owned = new Set<string>();
let selected: string | undefined;

function planRow(product: Product): HTMLElement {
	const row = document.createElement('label');
	row.className = 'plan';
	const radio = document.createElement('input');
	radio.type = 'radio';
	radio.name = 'plan';
	radio.checked = product.id === selected;
	radio.addEventListener('change', () => {
		selected = product.id;
		showBuyButton();
	});

	const name = document.createElement('span');
	const title = document.createElement('b');
	title.textContent = product.title;
	const detail = document.createElement('small');
	const trial = trialLabel(product);
	detail.textContent = trial ?? product.description;
	detail.classList.toggle('trial', trial !== undefined);
	name.append(title, detail);

	const price = document.createElement('span');
	price.className = 'price';
	const amount = document.createElement('b');
	amount.textContent = product.displayPrice;
	const per = document.createElement('small');
	const period = product.subscription?.period;
	per.textContent = period ? `a ${PERIODS[period] ?? period}` : 'once';
	price.append(amount, per);

	row.append(radio, name, price);
	return row;
}

function showBuyButton(): void {
	const product = products.find((p) => p.id === selected);
	const buy = element('buy') as HTMLButtonElement;
	buy.disabled = !product || owned.has(product.id);
	if (!product) buy.textContent = 'Nothing to buy here';
	else if (owned.has(product.id)) buy.textContent = 'You have this';
	else if (trialLabel(product)) buy.textContent = 'Try it free';
	else buy.textContent = product.subscription ? 'Subscribe' : 'Buy';
}

async function refresh(): Promise<void> {
	const support = await run('isSupported', isSupported);
	if (!support?.supported) {
		element('status').textContent = support?.reason ?? 'Not available here';
		showBuyButton();
		return;
	}
	const order = (product: Product) => PRODUCT_IDS.indexOf(product.id);
	products = ((await run('getProducts', () => getProducts(PRODUCT_IDS))) ?? []).sort(
		(a, b) => order(a) - order(b),
	);
	const entitlements = (await run('getEntitlements', getEntitlements)) ?? [];
	owned = new Set(entitlements.map((p) => p.productId));
	selected ??= products[0]?.id;
	element('products').replaceChildren(...products.map(planRow));
	showBuyButton();

	const plan = [...owned].find((id) => id.includes('.plus.'));
	if (!plan) return;
	const status = await run('getSubscriptionStatus', () =>
		getSubscriptionStatus(plan),
	);
	if (!status?.active) return;
	element('headline').textContent = 'Songbird Plus is yours';
	const date = status.expiresAt && new Date(status.expiresAt).toLocaleDateString();
	element('status').textContent = !date
		? 'Thank you for subscribing.'
		: status.willAutoRenew
			? `Renews on ${date}. Cancel any time.`
			: `Active until ${date}.`;
}

element('buy').addEventListener('click', async () => {
	const id = selected;
	if (!id) return;
	await run('purchase', () =>
		purchase(id, { appAccountToken: crypto.randomUUID() }),
	);
	await refresh();
});
element('restore').addEventListener('click', async () => {
	await run('restorePurchases', restorePurchases);
	await refresh();
});
element('manage').addEventListener(
	'click',
	() => void run('manageSubscriptions', manageSubscriptions),
);

// Listener first: purchases that completed while the app was closed are
// delivered as soon as it registers.
void run('listen purchaseUpdated', async () => {
	await onPurchaseUpdated((p) => {
		log('purchaseUpdated', { productId: p.productId, state: p.state });
		void refresh();
	});
}).then(refresh);
