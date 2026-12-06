import { test as base, expect } from '@playwright/test'

const test = base.extend({
  browserErrors: [
    async ({ page }, use) => {
      const errors = []
      page.on('pageerror', (error) => errors.push(error.message))
      page.on('response', (response) => {
        if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`)
      })
      await use()
      expect(errors).toEqual([])
    },
    { auto: true },
  ],
})

test('compiled example storefront preserves responsive layout and real assets', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('#MainContent h1')).toContainText('Your style.')
  await page.locator('[data-shelf-id]').scrollIntoViewIfNeeded()
  await expect(page.locator('[data-shelf-id] .swiper-slide')).toHaveCount(8)
  const expectedVisibleSlides = page.viewportSize().width >= 1024 ? 4 : page.viewportSize().width >= 680 ? 3 : 2
  await expect
    .poll(() =>
      page.locator('[data-shelf-id] .swiper').evaluate((carousel) => {
        const bounds = carousel.getBoundingClientRect()
        return Array.from(carousel.querySelectorAll('.swiper-slide')).filter((slide) => {
          const rect = slide.getBoundingClientRect()
          return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
        }).length
      }),
    )
    .toBe(expectedVisibleSlides)
  await page.evaluate(async () => {
    for (const image of document.images) image.loading = 'eager'
    await Promise.all(Array.from(document.images, (image) => image.decode()))
    await document.fonts.ready
  })
  await expect(page.locator('#shopify-section-footer footer')).toBeVisible()
  const layout = await page.evaluate(() => {
    const main = document.querySelector('#MainContent').getBoundingClientRect()
    const hero = document.querySelector('#shopify-section-hero').getBoundingClientRect()
    const shelf = document.querySelector('[data-shelf-id]').getBoundingClientRect()
    const footer = document.querySelector('#shopify-section-footer').getBoundingClientRect()
    return {
      overflow: document.documentElement.scrollWidth - innerWidth,
      mainWidth: main.width,
      heroHeight: hero.height,
      shelfBelowHero: shelf.top >= hero.bottom - 1,
      footerBelowShelf: footer.top > shelf.bottom,
      missingImages: Array.from(document.images)
        .filter((image) => !image.complete || image.naturalWidth === 0)
        .map((image) => image.src),
    }
  })
  expect(layout.overflow).toBeLessThanOrEqual(1)
  expect(layout.mainWidth).toBeGreaterThan(300)
  expect(layout.heroHeight).toBeGreaterThan(300)
  expect(layout.shelfBelowHero).toBe(true)
  expect(layout.footerBelowShelf).toBe(true)
  expect(layout.missingImages).toEqual([])
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(page).toHaveScreenshot('storefront.png', { fullPage: true })
})

test('example cart drawer fits the viewport and returns to its trigger', async ({ page }) => {
  await page.goto('/')
  const trigger = page.getByRole('button', { name: 'Your bag', exact: true })
  await expect(trigger).toBeVisible()
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Your bag', exact: true })
  await expect(dialog).toBeVisible()
  const bounds = await dialog.boundingBox()
  expect(bounds.x).toBeGreaterThanOrEqual(-1)
  expect(bounds.width).toBeLessThanOrEqual(page.viewportSize().width + 1)
  expect(bounds.height).toBeLessThanOrEqual(page.viewportSize().height + 1)
  await expect(page).toHaveScreenshot('cart-drawer.png')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(trigger).toBeFocused()
})
