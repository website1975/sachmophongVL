@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Cap Nhat Muc Luc & Thu Vien Sach Ebook HTML

echo ============================================================
echo   DANG QUET THU MUC SACH & CAP NHAT MUC LUC OFFLINE...
echo ============================================================
echo.

where python >nul 2>nul
if %errorlevel%==0 (
    python scripts\update_books.py
    goto :done
)

where py >nul 2>nul
if %errorlevel%==0 (
    py scripts\update_books.py
    goto :done
)

echo [LOI] Khong tim thay Python tren may!
echo Vui long cai dat Python 3 hoac dung nut "Tao / Sap xep Sach" trong ung dung.

:done
echo.
echo Hoan tat! Bay gio ban co the mo index.html hoac Mo_Ebook_Offline.bat,
echo hoac nen toan bo thu muc de gui cho dong nghiep.
echo.
pause
