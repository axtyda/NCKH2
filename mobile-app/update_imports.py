import os
import re

base_dir = r'c:\CODING\NCKH\main\NCKH2\mobile-app'
replacements = {
    'external-link': 'ui/ExternalLink',
    'haptic-tab': 'ui/HapticTab',
    'hello-wave': 'ui/HelloWave',
    'parallax-scroll-view': 'ui/ParallaxScrollView',
    'themed-text': 'ui/ThemedText',
    'themed-view': 'ui/ThemedView',
    'collapsible': 'ui/Collapsible',
    'icon-symbol': 'ui/IconSymbol',
    'icon-symbol.ios': 'ui/IconSymbol.ios',
    'ui/collapsible': 'ui/Collapsible',
    'ui/icon-symbol': 'ui/IconSymbol',
    'ui/icon-symbol.ios': 'ui/IconSymbol.ios'
}

def process_file(file_path):
    with open(file_path, 'r', encoding='utf-8') as f:
        content = f.read()

    new_content = content
    # Replace "@/components/[old_name]" or "../components/[old_name]" etc.
    for old_name, new_name in replacements.items():
        # Match from '.../components/[old_name]' or ".../components/[old_name]"
        # The positive lookbehind ensures it's preceeded by /components/
        pattern = r"(?<=/components/)" + re.escape(old_name) + r"(['\"])"
        new_content = re.sub(pattern, new_name + r"\1", new_content)

    if content != new_content:
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(new_content)
        print(f'Updated {file_path}')

for root, _, files in os.walk(base_dir):
    for file in files:
        if file.endswith('.tsx') or file.endswith('.ts'):
            process_file(os.path.join(root, file))
