"""Run with python tests/maps-ui.py http://127.0.0.1:8095/maps/ and Playwright."""
import sys
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for width,height in [(390,844),(1280,720)]:
        context=browser.new_context(viewport={'width':width,'height':height},has_touch=True)
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.goto(sys.argv[1],wait_until='domcontentloaded')
        page.wait_for_function('navigator.serviceWorker.controller')
        def click(s):
            page.get_by_text(s,exact=True).first.click()
        def view():
            return page.evaluate('[map.getCenter(),map.getZoom()]')
        context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        page.evaluate('map.setView([-33.45,116.2],11,{animate:false});db.rows=[]')
        before=view()
        for tab in ['Saved','Offline','Explore']:
            click(tab)
            assert view()==before
        field=page.locator('form input')
        for text in ['Wellington Street','Albany']:
            field.fill(text)
            field.press('Enter')
            page.locator('.row').first.wait_for()
            assert text in page.locator('.row').first.inner_text()
        page.locator('.row').first.click()
        click('Drive')
        page.wait_for_selector('#itinerary')
        page.wait_for_function('line._path.getBoundingClientRect().height>50')
        assert 'Offline' in page.locator('#progress').inner_text()
        before=view()
        click('Save')
        assert view()==before
        click('Back')
        assert field.input_value()=='albany'
        click('Explore')
        assert view()==before
        page.locator('.track-entry').click()
        page.wait_for_selector('.track-list button')
        assert 'Unnamed near' not in page.locator('.discover').inner_text()
        click('Nearby')
        assert 'Unnamed near' not in page.locator('.discover').inner_text()
        click('Mapped')
        page.locator('.region').select_option(label='Shark Bay')
        page.locator('.discover button').first.click()
        page.wait_for_selector('.leaflet-overlay-pane canvas')
        assert 'Access unverified' in page.locator('.warning').inner_text()
        click('4WD tracks')
        assert page.locator('.region').input_value()=='Shark Bay'
        page.locator('.region').select_option('')
        click('Discover')
        field.fill('GRR')
        page.locator('.track-list button').filter(has_text='Gibb River Road').first.click()
        before=view()
        click('4WD tracks')
        click('Trips')
        click('4WD tracks')
        assert field.input_value()=='GRR' and view()==before
        assert not errors,errors
        print(width,'offline routing and navigation passed')
        context.close()
