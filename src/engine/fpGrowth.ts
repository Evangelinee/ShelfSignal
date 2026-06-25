import type { AssociationRule, Transaction } from "../lib/types";

export interface FPGrowthSettings {
  minSupport: number;
  minConfidence: number;
  minLift: number;
  maxItemsetSize: number;
}

export interface FrequentItemset {
  items: string[];
  support: number;
  supportCount: number;
  basketCount: number;
}

export interface FPGrowthResult {
  basketCount: number;
  frequentItemsets: FrequentItemset[];
  rules: AssociationRule[];
}

export interface AssociatedProduct {
  skuId: string;
  support: number;
  confidence: number;
  lift: number;
}

export interface AssociationContext {
  skuId: string;
  explanation: string;
  relatedProducts: AssociatedProduct[];
  recommendation: string;
}

export const DEFAULT_FP_GROWTH_SETTINGS: Readonly<FPGrowthSettings> = {
  minSupport: 0.02,
  minConfidence: 0.3,
  minLift: 1.1,
  maxItemsetSize: 3,
};

interface WeightedBasket {
  items: string[];
  count: number;
}

class FPNode {
  readonly children = new Map<string, FPNode>();
  next: FPNode | undefined;

  constructor(
    readonly item: string | null,
    public count: number,
    readonly parent: FPNode | null,
  ) {}
}

interface HeaderEntry {
  supportCount: number;
  head?: FPNode;
  tail?: FPNode;
}

interface FPTree {
  root: FPNode;
  header: Map<string, HeaderEntry>;
}

function validateSettings(settings: FPGrowthSettings): void {
  if (settings.minSupport <= 0 || settings.minSupport > 1) {
    throw new Error("minSupport must be greater than 0 and at most 1.");
  }
  if (settings.minConfidence < 0 || settings.minConfidence > 1) {
    throw new Error("minConfidence must be between 0 and 1.");
  }
  if (settings.minLift < 0) {
    throw new Error("minLift cannot be negative.");
  }
  if (
    !Number.isInteger(settings.maxItemsetSize) ||
    settings.maxItemsetSize < 1 ||
    settings.maxItemsetSize > 3
  ) {
    throw new Error("maxItemsetSize must be an integer from 1 to 3.");
  }
}

function itemsetKey(items: readonly string[]): string {
  return [...items].sort().join("\u0000");
}

function subsets(items: readonly string[]): string[][] {
  const results: string[][] = [];
  const limit = 2 ** items.length;
  for (let mask = 1; mask < limit - 1; mask += 1) {
    const subset: string[] = [];
    items.forEach((item, index) => {
      if ((mask & (1 << index)) !== 0) subset.push(item);
    });
    results.push(subset);
  }
  return results;
}

export function transactionsToBaskets(
  transactions: readonly Transaction[],
): string[][] {
  const byInvoice = new Map<string, Set<string>>();

  for (const transaction of transactions) {
    const invoiceId = transaction.invoiceId.trim();
    const skuId = transaction.skuId.trim();
    if (!invoiceId || !skuId || transaction.quantity <= 0) continue;
    const basket = byInvoice.get(invoiceId) ?? new Set<string>();
    basket.add(skuId);
    byInvoice.set(invoiceId, basket);
  }

  return [...byInvoice.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, basket]) => [...basket].sort());
}

function buildTree(
  baskets: readonly WeightedBasket[],
  minimumSupportCount: number,
): FPTree | null {
  const itemCounts = new Map<string, number>();
  for (const basket of baskets) {
    for (const item of new Set(basket.items)) {
      itemCounts.set(item, (itemCounts.get(item) ?? 0) + basket.count);
    }
  }

  const frequentCounts = new Map(
    [...itemCounts.entries()].filter(
      ([, count]) => count >= minimumSupportCount,
    ),
  );
  if (frequentCounts.size === 0) return null;

  const root = new FPNode(null, 0, null);
  const header = new Map<string, HeaderEntry>(
    [...frequentCounts.entries()].map(([item, supportCount]) => [
      item,
      { supportCount },
    ]),
  );

  for (const basket of baskets) {
    const orderedItems = [...new Set(basket.items)]
      .filter((item) => frequentCounts.has(item))
      .sort(
        (left, right) =>
          frequentCounts.get(right)! - frequentCounts.get(left)! ||
          left.localeCompare(right),
      );
    let parent = root;

    for (const item of orderedItems) {
      let child = parent.children.get(item);
      if (!child) {
        child = new FPNode(item, 0, parent);
        parent.children.set(item, child);
        const entry = header.get(item)!;
        if (!entry.head) {
          entry.head = child;
        } else {
          entry.tail!.next = child;
        }
        entry.tail = child;
      }
      child.count += basket.count;
      parent = child;
    }
  }

  return { root, header };
}

function conditionalPatternBase(entry: HeaderEntry): WeightedBasket[] {
  const patterns: WeightedBasket[] = [];
  let node = entry.head;

  while (node) {
    const path: string[] = [];
    let parent = node.parent;
    while (parent?.item !== null && parent?.item !== undefined) {
      path.push(parent.item);
      parent = parent.parent;
    }
    if (path.length > 0) {
      patterns.push({ items: path.reverse(), count: node.count });
    }
    node = node.next;
  }

  return patterns;
}

function mineTree(
  tree: FPTree,
  suffix: readonly string[],
  minimumSupportCount: number,
  maximumItemsetSize: number,
  itemsets: Map<string, { items: string[]; supportCount: number }>,
): void {
  const miningOrder = [...tree.header.entries()].sort(
    ([leftItem, left], [rightItem, right]) =>
      left.supportCount - right.supportCount ||
      leftItem.localeCompare(rightItem),
  );

  for (const [item, entry] of miningOrder) {
    const items = [...suffix, item].sort();
    const key = itemsetKey(items);
    const existing = itemsets.get(key);
    if (!existing || entry.supportCount > existing.supportCount) {
      itemsets.set(key, { items, supportCount: entry.supportCount });
    }

    if (items.length >= maximumItemsetSize) continue;
    const conditionalTree = buildTree(
      conditionalPatternBase(entry),
      minimumSupportCount,
    );
    if (conditionalTree) {
      mineTree(
        conditionalTree,
        items,
        minimumSupportCount,
        maximumItemsetSize,
        itemsets,
      );
    }
  }
}

export function mineFrequentItemsets(
  baskets: readonly (readonly string[])[],
  settings: Partial<FPGrowthSettings> = {},
): FrequentItemset[] {
  const resolved: FPGrowthSettings = {
    ...DEFAULT_FP_GROWTH_SETTINGS,
    ...settings,
    maxItemsetSize: Math.min(settings.maxItemsetSize ?? 3, 3),
  };
  validateSettings(resolved);
  if (baskets.length === 0) return [];

  const minimumSupportCount = Math.max(
    1,
    Math.ceil(resolved.minSupport * baskets.length),
  );
  const tree = buildTree(
    baskets.map((basket) => ({
      items: [...new Set(basket)].filter(Boolean),
      count: 1,
    })),
    minimumSupportCount,
  );
  if (!tree) return [];

  const itemsetMap = new Map<
    string,
    { items: string[]; supportCount: number }
  >();
  mineTree(
    tree,
    [],
    minimumSupportCount,
    resolved.maxItemsetSize,
    itemsetMap,
  );

  return [...itemsetMap.values()]
    .map(({ items, supportCount }) => ({
      items,
      supportCount,
      support: supportCount / baskets.length,
      basketCount: baskets.length,
    }))
    .sort(
      (left, right) =>
        right.supportCount - left.supportCount ||
        left.items.length - right.items.length ||
        itemsetKey(left.items).localeCompare(itemsetKey(right.items)),
    );
}

export function generateAssociationRules(
  frequentItemsets: readonly FrequentItemset[],
  settings: Partial<FPGrowthSettings> = {},
): AssociationRule[] {
  const resolved: FPGrowthSettings = {
    ...DEFAULT_FP_GROWTH_SETTINGS,
    ...settings,
    maxItemsetSize: Math.min(settings.maxItemsetSize ?? 3, 3),
  };
  validateSettings(resolved);
  const supportCountByItemset = new Map(
    frequentItemsets.map((itemset) => [
      itemsetKey(itemset.items),
      itemset.supportCount,
    ]),
  );
  const basketCount = frequentItemsets[0]?.basketCount ?? 0;
  if (basketCount === 0) return [];

  const rules: AssociationRule[] = [];
  for (const itemset of frequentItemsets) {
    if (itemset.items.length < 2 || itemset.items.length > 3) continue;

    for (const antecedent of subsets(itemset.items)) {
      const antecedentSet = new Set(antecedent);
      const consequent = itemset.items.filter(
        (item) => !antecedentSet.has(item),
      );
      const antecedentCount = supportCountByItemset.get(
        itemsetKey(antecedent),
      );
      const consequentCount = supportCountByItemset.get(
        itemsetKey(consequent),
      );
      if (!antecedentCount || !consequentCount) continue;

      const support = itemset.supportCount / basketCount;
      const confidence = itemset.supportCount / antecedentCount;
      const consequentSupport = consequentCount / basketCount;
      const lift = confidence / consequentSupport;

      if (
        support >= resolved.minSupport &&
        confidence >= resolved.minConfidence &&
        lift >= resolved.minLift
      ) {
        rules.push({
          antecedent: [...antecedent].sort(),
          consequent: [...consequent].sort(),
          support,
          confidence,
          lift,
          basketCount,
        });
      }
    }
  }

  return rules.sort(
    (left, right) =>
      right.lift - left.lift ||
      right.confidence - left.confidence ||
      right.support - left.support ||
      itemsetKey(left.antecedent).localeCompare(itemsetKey(right.antecedent)) ||
      itemsetKey(left.consequent).localeCompare(itemsetKey(right.consequent)),
  );
}

export function runFPGrowth(
  transactions: readonly Transaction[],
  settings: Partial<FPGrowthSettings> = {},
): FPGrowthResult {
  const baskets = transactionsToBaskets(transactions);
  const frequentItemsets = mineFrequentItemsets(baskets, settings);
  return {
    basketCount: baskets.length,
    frequentItemsets,
    rules: generateAssociationRules(frequentItemsets, settings),
  };
}

export function getAssociationContextForSku(
  skuId: string,
  rules: readonly AssociationRule[],
  maximumProducts = 5,
): AssociationContext {
  const bestByRelatedSku = new Map<string, AssociatedProduct>();

  for (const rule of rules) {
    if (
      !rule.antecedent.includes(skuId) &&
      !rule.consequent.includes(skuId)
    ) {
      continue;
    }
    const relatedSkus = new Set(
      [...rule.antecedent, ...rule.consequent].filter(
        (item) => item !== skuId,
      ),
    );
    for (const relatedSku of relatedSkus) {
      const candidate: AssociatedProduct = {
        skuId: relatedSku,
        support: rule.support,
        confidence: rule.confidence,
        lift: rule.lift,
      };
      const current = bestByRelatedSku.get(relatedSku);
      if (
        !current ||
        candidate.lift > current.lift ||
        (candidate.lift === current.lift &&
          candidate.confidence > current.confidence) ||
        (candidate.lift === current.lift &&
          candidate.confidence === current.confidence &&
          candidate.support > current.support)
      ) {
        bestByRelatedSku.set(relatedSku, candidate);
      }
    }
  }

  const relatedProducts = [...bestByRelatedSku.values()]
    .sort(
      (left, right) =>
        right.lift - left.lift ||
        right.confidence - left.confidence ||
        right.support - left.support ||
        left.skuId.localeCompare(right.skuId),
    )
    .slice(0, Math.max(0, Math.min(5, maximumProducts)));

  return {
    skuId,
    explanation:
      "Customers frequently purchase this item with the following products.",
    relatedProducts,
    recommendation:
      "Consider checking related high-demand products during the same shelf review.",
  };
}
