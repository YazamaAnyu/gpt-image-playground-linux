// @vitest-environment jsdom

import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import AboutSettingsTab from './AboutSettingsTab'

it('关于页同时标注上游作者与本分支 AppImage 编译者', () => {
  const html = renderToStaticMarkup(<AboutSettingsTab onOpenFontLicenses={() => {}} />)
  expect(html).toContain('上游作者')
  expect(html).toContain('@CookSleep')
  expect(html).toContain('AppImage 编译者')
  expect(html).toContain('@YazamaAnyu')
  expect(html).toContain('https://github.com/CookSleep/gpt_image_playground')
  expect(html).toContain('https://github.com/YazamaAnyu/gpt-image-playground-linux')
  expect(html).toContain('本分支仓库')
  expect(html).toContain('反馈本分支问题')
})
