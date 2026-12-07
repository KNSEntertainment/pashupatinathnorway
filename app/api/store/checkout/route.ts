import { NextResponse } from "next/server";
import Stripe from "stripe";
import connectDB from "@/lib/mongodb";
import Order from "@/models/Order.Model";
import Product from "@/models/Product.Model";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
	apiVersion: "2026-02-25.clover",
});

interface CheckoutItem {
	product: {
		_id: string;
		price: number;
		name: { en: string; no?: string; ne?: string };
		description?: { en: string; no?: string; ne?: string };
		imageUrl: string;
		type?: string;
	};
	quantity: number;
	variant?: string;
}

export async function POST(request: Request) {
	try {
		await connectDB();

		const { customerInfo, items, notes, locale = 'en' } = await request.json();

		// Validate required fields
		if (!customerInfo || !customerInfo.name || !customerInfo.email || !customerInfo.phone) {
			return NextResponse.json({ error: "Customer information is required" }, { status: 400 });
		}

		if (!Array.isArray(items) || items.length === 0) {
			return NextResponse.json({ error: "No items in cart" }, { status: 400 });
		}

		// Validate quantities
		for (const item of items as CheckoutItem[]) {
			if (!item?.product?._id || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 100) {
				return NextResponse.json({ error: "Invalid cart item or quantity" }, { status: 400 });
			}
		}

		// Fetch authoritative product records from database (never trust client prices)
		const uniqueProductIds = Array.from(new Set(items.map((item: CheckoutItem) => String(item.product._id))));
		const products = await Product.find({ _id: { $in: uniqueProductIds }, isActive: true });

		if (products.length !== uniqueProductIds.length) {
			return NextResponse.json({ error: "Some products are not available" }, { status: 400 });
		}

		const productMap = new Map(products.map((p) => [p._id.toString(), p]));

		// Check stock availability against aggregated quantities per product
		const requestedQtyByProduct = new Map<string, number>();
		for (const item of items as CheckoutItem[]) {
			const pid = String(item.product._id);
			requestedQtyByProduct.set(pid, (requestedQtyByProduct.get(pid) || 0) + item.quantity);
		}
		for (const [pid, totalQty] of requestedQtyByProduct.entries()) {
			const product = productMap.get(pid);
			if (!product) {
				return NextResponse.json({ error: `Product not found: ${pid}` }, { status: 400 });
			}
			if (!product.isDigital && product.stockQuantity !== undefined && totalQty > product.stockQuantity) {
				return NextResponse.json({ error: `Not enough stock for ${product.name.en}` }, { status: 400 });
			}
		}

		// Compute authoritative totals server-side from database Product prices
		const currency = "NOK";
		let hasPhysicalProduct = false;
		let computedSubtotal = 0;

		const orderItems = (items as CheckoutItem[]).map((item) => {
			const product = productMap.get(String(item.product._id))!;
			const unitPrice = Number(product.price);
			if (!product.isDigital) {
				hasPhysicalProduct = true;
			}
			computedSubtotal += unitPrice * item.quantity;
			return {
				product: product._id,
				quantity: item.quantity,
				price: unitPrice,
				variant: item.variant,
				productSnapshot: {
					name: product.name,
					imageUrl: product.imageUrl,
					type: product.type,
					isDigital: product.isDigital,
				},
			};
		});

		const computedTax = Math.round(computedSubtotal * 0.25 * 100) / 100;
		const computedShipping = hasPhysicalProduct ? 50 : 0;
		const computedTotal = Math.round((computedSubtotal + computedTax + computedShipping) * 100) / 100;

		const order = await Order.create({
			customerInfo,
			items: orderItems,
			subtotal: computedSubtotal,
			tax: computedTax,
			shipping: computedShipping,
			total: computedTotal,
			currency,
			paymentMethod: "stripe",
			paymentStatus: "pending",
			status: "pending",
			notes,
		});

		// Create Stripe line items using authoritative database prices
		const lineItems = (items as CheckoutItem[]).map((item) => {
			const product = productMap.get(String(item.product._id))!;
			return {
				price_data: {
					currency: currency.toLowerCase(),
					product_data: {
						name: product.name.en || "Product",
						description: product.description?.en || "",
						images: product.imageUrl ? [product.imageUrl] : [],
					},
					unit_amount: Math.round(Number(product.price) * 100), // Convert to øre
				},
				quantity: item.quantity,
			};
		});

		// Add shipping as a separate line item if applicable
		if (computedShipping > 0) {
			lineItems.push({
				price_data: {
					currency: currency.toLowerCase(),
					product_data: {
						name: "Shipping",
						description: "Standard shipping for physical products",
						images: [],
					},
					unit_amount: computedShipping * 100,
				},
				quantity: 1,
			});
		}

		// Create Stripe checkout session
		const session = await stripe.checkout.sessions.create({
			line_items: lineItems,
			mode: "payment",
			success_url: `${process.env.NEXT_PUBLIC_BASE_URL}/${locale}/store/success?session_id={CHECKOUT_SESSION_ID}`,
			cancel_url: `${process.env.NEXT_PUBLIC_BASE_URL}/${locale}/checkout?canceled=true`,
			customer_email: customerInfo.email,
			metadata: {
				orderId: order._id.toString(),
				customerName: customerInfo.name,
			},
			shipping_address_collection: {
				allowed_countries: ['NO'], // Only allow Norway for now
			},
			payment_method_options: {
				card: {
					request_three_d_secure: 'automatic',
				},
			},
			automatic_tax: {
				enabled: true,
			},
		});

		// Update order with Stripe session ID
		await Order.findByIdAndUpdate(order._id, {
			stripeSessionId: session.id,
		});

		return NextResponse.json({ url: session.url }, { status: 200 });
	} catch (error) {
		console.error("Store checkout error:", error);
		return NextResponse.json({ error: "Failed to create checkout session" }, { status: 500 });
	}
}
