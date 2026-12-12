'use snippets'

import { RenderSvg, t } from 'liquidify'

import { MiniCart } from '@theme/app/components/MiniCart'
import { SearchDrawer } from '@theme/app/components/Search/Drawer'

export const HeaderUserOptions = () => {
	return (
		<div className='icon-button-group'>
			<SearchDrawer />

			<a href={routes.account_login_url} className='icon-button' aria-label={t('header.account_login')}>
				<RenderSvg name='avatar-icon.svg' />
			</a>

			<MiniCart elementId='mini-cart' />
		</div>
	)
}
