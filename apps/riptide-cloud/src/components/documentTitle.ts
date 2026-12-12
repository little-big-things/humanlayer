const PRODUCT_NAME = 'Reef'

export function formatDocumentTitle(resourceName?: string | null, defaultTitle = 'Reef admin'): string {
	return resourceName ? `${resourceName} | ${PRODUCT_NAME}` : defaultTitle
}
