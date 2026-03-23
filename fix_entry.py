import sys
import os

path = 'c:/Users/Lenovo/Desktop/NCKH2/frontend/src/pages/admin/sessions/EntryPanel.jsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

target1 = """    } catch (err) {
      showToast(`Lỗi tra cứu: ${err.message}`, 'error');
    } finally {"""

replacement1 = """    } catch (err) {
      if (err.status === 404) {
        setLookupResult({
          type: 'ready',
          rfid: rfid.trim(),
        });
      } else {
        showToast(`Lỗi tra cứu: ${err.message}`, 'error');
      }
    } finally {"""

content = content.replace(target1.replace('\n', '\r\n'), replacement1.replace('\n', '\r\n'))
content = content.replace(target1, replacement1) 

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(content)

print('Done replacement for EntryPanel')
