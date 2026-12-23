"""Build the market-free formal userscript. Does not install or publish anything."""
from pathlib import Path
import subprocess
import sys
import argparse
import base64
import json
from urllib.parse import quote

root = Path(__file__).resolve().parent.parent
parser = argparse.ArgumentParser(description='Build the SeaTalk Sticker Helper release from reviewed local sources.')
parser.add_argument('--version', default='5.6.1')
parser.add_argument('--output', default='SeaTalk-Personal-GIF-Avatar-Helper.user.js')
args = parser.parse_args()
version = args.version
output = root / args.output
output.parent.mkdir(parents=True, exist_ok=True)
subprocess.run([sys.executable, str(root / 'tools/build-resource-avatar-beta.py'),
    '--source', 'tools/base/collections-base.user.js',
    '--version', version, '--output', str(output)], check=True)
source = output.read_text()
# Tampermonkey uses the base name and namespace to identify an existing installation.
# Localized titles can show the version without changing that identity.
name_en = '// @name:en      SeaTalk Sticker Helper'
assert source.count(name_en + '\n') == 1
source = source.replace(name_en + '\n', (
    f'// @name:zh-CN   SeaTalk 表情助手 · v{version}\n'
    f'{name_en} · v{version}\n'
), 1)
replacements = {
    '收藏整合测试版：在 SeaTalk Web 内筛选表情，准备你的市场候选清单。': '5.0 预览版：适配新版个人 GIF 头像，新增收藏表情批量管理。',
    'Collections beta: curate stickers in SeaTalk Web for the next market experiment.': '5.0 preview: updated personal GIF avatars and batch management for favorite stickers.',
    '收藏删除有预览和二次确认；表情市场将后续验证': '修复个人 GIF 头像更新；收藏删除须预览并确认',
    'Deletion requires preview and confirmation; the market comes later': 'Fix personal GIF avatar updates; preview and confirm favorite removals',
    '勾选、命名并导出候选 JSON，切换功能保留当前选择': '勾选、填写导出名称并导出 JSON，切换功能保留当前选择',
    'Name and export selected candidates; switching preserves selections': 'Name and export selections; switching tools preserves selections',
    '候选表情': '收藏表情',
    '已选预设': '已选收藏',
    '加入候选': '选择此表情',
    '点击图片放大预览，勾选并填写名称后导出。': '点击图片放大预览，勾选后可批量删除或导出。名称仅用于导出，不修改 SeaTalk 收藏。',
}
for old, new in replacements.items():
    assert old in source, old
    source = source.replace(old, new)
# Use only named build inputs. The workshop runs in the private workspace closure.
# Both modes reuse the same upload checks, local renderer and original avatar code.
def module(name):
    return (root / 'tools' / name).read_text()

def section(code, first, last):
    assert code.count(first) == 1, first
    start = code.index(first)
    return code[start:code.index(last, start+1)]

def embed(code, slot, content):
    assert code.count(slot) == 1, slot
    return code.replace(slot, content)

def studio(name):
    return module('studio/' + name).replace('export function ', 'function ')

detector = section(source, '  function readUint32(bytes', '  function getSafeAnimationCheckUrl(')
# Count the whole local GIF before accepting it. Chat previews just need two frames.
detector = detector.replace('        if (frameCount >= 2) {\n          return frameCount;\n        }', '', 1)
group_match = section(source, '    function groupAvatarMatches(editor, gifId) {', '    function refreshGroupContext() {')
editor = embed(studio('editor.js'), '/*DECORATION_CONTROLS*/', studio('controls.js'))
dialog = embed(studio('dialog.js'), '/*EDITOR*/', editor)
dialog = embed(dialog, '/*STUDIO_CSS*/', studio('dialog.css'))
workshop = '\n'.join([
    'const localStudio={};', studio('ornaments.js'), studio('renderer.js'), studio('encoder.js'), detector,
    studio('gif-source.js'), studio('gif-timeline.js'),
    studio('still.js'), dialog, studio('receipt.js'), module('avatar-resource-discovery.js'),
    module('avatar-resource-updater.js'), studio('native.js'), studio('picker.js'),
    studio('cleanup.js'), group_match, studio('group.js'), studio('session.js'),
])
launchers = '\n'.join([
    '  function installStudioProfile(activate) {', studio('mount.js'), studio('profile.js'),
    section(studio('group.js'), 'function studioGroupControls(){', '// React may reuse'),
    studio('group-mount.js'), '    watchOwnProfile(activate);', '    watchGroupStudio(activate);', '  }',
])
hat = 'data:image/svg+xml,' + quote(module('holiday/hat.svg').strip(), safe='!~*()')
crown = 'data:image/svg+xml,' + quote(module('holiday/crown.svg').strip(), safe='!~*()')
style = embed(module('holiday/winter.css'), '%%HAT%%', hat)
style = embed(style, '%%CROWN%%', crown)
scene = embed(module('holiday/winter.js'), '"%%WINTER_STYLE%%"', json.dumps(style))
scene = embed(scene, '"%%SNOW_SCENE%%"', json.dumps(module('holiday/snow.html')))
card = embed(module('holiday/greeting.html'), '%%SEAL%%', module('holiday/winter-seal.svg').strip())
greeting = embed(module('holiday/greeting.js'), '"%%GREETING_CARD%%"', json.dumps(card, ensure_ascii=False))

start = source.index('function launchFavoritesGallery(')
end = source.index('\n  function init()', start)
workspace = embed(module('favorites-workspace.js'), '  /* AVATAR_WORKSHOP */', workshop)
# Both module badges use the same build version as the userscript metadata.
workspace = workspace.replace('/* HELPER_BUILD_VERSION */ "dev"', __import__('json').dumps(version))
controls = (root / 'tools/sticker-icons.js').read_text() + '\n' + (root / 'tools/helper-navigation.js').read_text()
shared_style = (root / 'tools/helper-ui.css').read_text()
grid_style = (root / 'tools/sticker-grid.css').read_text()
workspace = workspace.replace('  /* STICKER_ICONS */', controls)
workspace = workspace.replace('/* HELPER_STYLE */', __import__('json').dumps(shared_style.replace('SCOPE', ':host') + grid_style))
workspace = workspace.replace('    /* FAVORITES_IMPACT_STYLE */', (root / 'tools/favorites-impact.css').read_text())
workspace = workspace.replace('  /* FAVORITES_I18N */', (root / 'tools/favorites-i18n.js').read_text())
workspace = workspace.replace('  /* PERSONAL_CORE */', (root / 'tools/personal-settings-core.js').read_text())
workspace = workspace.replace('  /* SEND_CORE */', (root / 'tools/sticker-send-core.js').read_text())
workspace = workspace.replace('  /* PERSONAL_MARKUP */', (root / 'tools/personal-settings-markup.html').read_text())
workspace = workspace.replace('  /* WORKSPACE_CHROME */', (root / 'tools/workspace-chrome.js').read_text())
workspace = workspace.replace('  /* WORKSPACE_STYLE */', (root / 'tools/workspace-chrome.css').read_text())
workspace = workspace.replace('  /* PERSONAL_UI */', (root / 'tools/personal-settings-ui.js').read_text())
workspace = workspace.replace('  /* FAVORITES_ORGANIZATION */', (root / 'tools/favorites-organization.js').read_text())
workspace = workspace.replace('  /* QUICK_PICKER */', (root / 'tools/quick-picker-workspace.js').read_text())
workspace = workspace.replace('  /* CHAT_CAPTURE */', (root / 'tools/chat-capture.js').read_text())
workspace = workspace.replace('  /* SEND_UI */', (root / 'tools/sticker-send-ui.js').read_text())
workspace = workspace.replace('  /* WORKSPACE_ACCOUNT */', (root / 'tools/workspace-account.js').read_text())
workspace = workspace.replace('  /* SHARE_HELPERS */', (root / 'tools/sticker-share.js').read_text())
account_module = (root / 'tools/favorites-account-module.js').read_text()
workspace = workspace.replace('  /* FAVORITES_ACCOUNT_MODULE */', account_module)
workspace = workspace.replace('  /* WORKSPACE_TASKS */', (root / 'tools/favorites-tasks.js').read_text())
workspace = workspace.replace('  /* WORKSPACE_GEOMETRY */', (root / 'tools/favorites-geometry.js').read_text())
workspace = workspace.replace('  /* SHARE_UI */', (root / 'tools/sticker-share-ui.js').read_text())
split_source = (root / 'tools/helper-split-layout.js').read_text()
plan = split_source[:split_source.index('function installHelperLayout()')]
installer = split_source[split_source.index('function installHelperLayout()'):].replace('  /* SPLIT_PLAN */', plan)
toolbar = (root / 'tools/quick-picker-toolbar.js').read_text()
seal = base64.b64encode((root / 'tools/quick-picker-seal.png').read_bytes()).decode('ascii')
assert toolbar.count('__QUICK_PICKER_SEAL__') == 1
toolbar = toolbar.replace('__QUICK_PICKER_SEAL__', seal)
source = source[:start] + workspace + '\n' + installer + '\n' + toolbar + source[end:]
source = source.replace('  function init() {', (root / 'tools/personal-settings-core.js').read_text() + '\n' + (root / 'tools/personal-settings-bridge.js').read_text().replace('  /* FAVORITES_ACCOUNT_MODULE */', account_module) + '\n  function init() {', 1)
source = source.replace('  function activateHelperPanel(panel) {', '  function activateHelperPanel(panel) {\n    installPersonalSettingsBridge();\n    startHelperLayout();', 1)
source = embed(source, '  function init() {', '\n'.join([launchers, scene, greeting, '  function init() {']))
locale_block = '          state.locale = locale;\n          saveState();\n          renderPanel();'
assert source.count(locale_block) == 1
source = source.replace(locale_block, '          setHelperLocale(locale);')
locale_bridge = '''  function setHelperLocale(locale) {
    if (locale !== "zh" && locale !== "en") return;
    state.locale = locale;
    saveState();
    if (document.getElementById(PANEL_ID)?.classList.contains("spga-open")) renderPanel();
    window.dispatchEvent(new CustomEvent("spga:locale-change", {detail:locale}));
  }
  if (typeof window !== "undefined") window.addEventListener("spga:locale-request", event => setHelperLocale(event.detail));
'''
source = source.replace('  function init() {', locale_bridge + '  function init() {', 1)

bridge = '''  function startHelperLayout() {
    try {
      if (typeof unsafeWindow !== "undefined" && typeof unsafeWindow.Function === "function") {
        unsafeWindow.Function(`return (${installHelperLayout.toString()})();`)();
      }
    } catch (_) { /* Keep the ordinary floating helper if layout setup is unavailable. */ }
  }
'''
source = source.replace('  function init() {', bridge + '  function init() {')
source = source.replace('      launchFavoritesGallery, openCollectionsWorkspace,', '      installHelperLayout, launchFavoritesGallery, openCollectionsWorkspace,')

source = source.replace('勾选、填写导出名称并导出 JSON，切换功能保留当前选择', '选择表情生成分享口令，导入口令预览并批量添加')
source = source.replace('Name and export selections; switching tools preserves selections', 'Share selected stickers with a code; preview and import shared stickers')
# Align the compact avatar panel with the same header and control styling.
source = source.replace('title: "SeaTalk GIF 头像助手"', 'title: "SeaTalk GIF 助手"')
source = source.replace('title: "SeaTalk GIF Avatar"', 'title: "SeaTalk GIF Helper"')
source = source.replace('helperToggle: "GIF头像助手"', 'helperToggle: "SeaTalk GIF 助手"')
source = source.replace('helperToggle: "GIF Avatar"', 'helperToggle: "SeaTalk GIF Helper"')
# These views run in different realms. Embed the same navigation and design tokens in each.
assert source.count('/* AVATAR_CONTROLS */') == source.count('/* AVATAR_PANEL_STYLE */') == 1
source = source.replace('/* AVATAR_CONTROLS */', controls + '\n' + (root / 'tools/helper-updates.js').read_text())
source = source.replace('/* AVATAR_PANEL_STYLE */', shared_style.replace('SCOPE', '#${PANEL_ID}') + (root / 'tools/avatar-panel.css').read_text())
assert all(word not in source for word in ['launchStickerMarket', 'MARKET_CATALOG', 'openMarketWorkspace', '市场', 'market'])
source = source.replace('5.0 预览版：适配新版个人 GIF 头像，新增收藏表情批量管理。', '适配新版个人 GIF 头像，新增收藏表情批量管理与分享。')
source = source.replace('5.0 preview: updated personal GIF avatars and batch management for favorite stickers.', 'Updated personal GIF avatars, batch favorites management and sticker sharing.')
assert '5.0 预览版' not in source and '5.0 preview' not in source
assert '@version      ' + version in source
# Keep the display names in the interface consistent.
product_names = [
    ('SeaTalk GIF Avatar Helper', 'SeaTalk Sticker Helper'),
    ('SeaTalk GIF Helper', 'SeaTalk Sticker Helper'),
    ('SeaTalk GIF 助手', 'SeaTalk 表情助手'),
    ('我的收藏', '我的表情'),
    ('My favorites', 'My stickers'),
    ('Avatar helper', 'GIF avatars'),
    ('avatar helper', 'GIF avatars'),
    ('头像助手', 'GIF 头像'),
]
product_lines = []
for line in source.splitlines(keepends=True):
    if not line.startswith('// @name'):
        for old, new in product_names:
            line = line.replace(old, new)
    product_lines.append(line)
source = ''.join(product_lines)
import re
release_copy = {
    'updateTitle': ['跨年特别版 · 头像工坊', 'Avatar workshop · Hello 2027'],
    'updateSubtitle': ['点小海豹 → 头像工坊，用照片或原有 GIF 试试。', 'Open Avatars from the seal and try a photo or GIF.'],
    'updateHighlightOne': ['11 款方形边框，点「动态边框」让它动起来', 'Choose from 11 frames and animate any of them'],
    'updateHighlightTwo': ['拖动圣诞帽、皇冠或蝴蝶结，拉右下角调大小', 'Drag the hat, crown or bow and pull the corner to resize'],
    'updateHighlightThree': ['试试烟花、花瓣和泡泡，原有 GIF 继续动', 'Add fireworks, petals or bubbles. GIFs keep moving.'],
    'updateHighlightFour': ['静态照片只加静态装饰，仍可保存为 PNG', 'Still photos with static decorations stay PNGs'],
}
for key, values in release_copy.items():
    pattern = re.compile(r'(^      ' + key + r': )"[^\n]*",', re.M)
    matches = list(pattern.finditer(source))
    assert len(matches) == 2, key
    for match, value in reversed(list(zip(matches, values))):
        source = source[:match.start()] + match.group(1) + __import__('json').dumps(value, ensure_ascii=False) + ',' + source[match.end():]
assert source.count('new URL("/refresh/"') == 1
assert source.count('token: services.session.fileServerToken') == 1
output.write_text(source)
print(output)

