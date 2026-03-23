import sys
import os

path = 'c:/Users/Lenovo/Desktop/NCKH2/frontend/src/pages/GateControlPage.jsx'
with open(path, 'r', encoding='utf-8') as f:
    content = f.read()

target1 = """    } catch (err) {
      showSnackbar(`Lỗi kiểm tra thẻ: ${err.message}`, 'error');
      return;
    }
    setRfidScanned(true);"""

replacement1 = """    } catch (err) {
      if (err.status === 404) {
        // Active session not found (good for entry)
      } else {
        showSnackbar(`Lỗi kiểm tra thẻ: ${err.message}`, 'error');
        return;
      }
    }
    setRfidScanned(true);"""

target2 = """      } catch (err) {
        showSnackbar(`Lỗi kiểm tra thẻ: ${err.message}`, 'error');
      }
    }, 150);"""

replacement2 = """      } catch (err) {
        if (err.status === 404) {
          setRfidScanned(true);
          setWorkflowTriggered(false);
        } else {
          showSnackbar(`Lỗi kiểm tra thẻ: ${err.message}`, 'error');
        }
      }
    }, 150);"""

content = content.replace(target1.replace('\n', '\r\n'), replacement1.replace('\n', '\r\n'))
content = content.replace(target1, replacement1) 

content = content.replace(target2.replace('\n', '\r\n'), replacement2.replace('\n', '\r\n'))
content = content.replace(target2, replacement2)

with open(path, 'w', encoding='utf-8', newline='') as f:
    f.write(content)

print('Done replacement')
