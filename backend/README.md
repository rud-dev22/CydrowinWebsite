# Lokalny katalog Cydrowin

## Codzienna praca

1. Po ponownym uruchomieniu komputera otwórz PowerShell w katalogu projektu i wykonaj `.\backend\local.ps1 Start`.
2. Otwórz [Produkty w panelu WooCommerce](http://127.0.0.1:18780/zaplecze/wp-admin/edit.php?post_type=product). Login to `katalog`. Początkowe hasło znajduje się w pliku `%USERPROFILE%\AppData\Local\Cydrowin\Katalog\haslo-panelu.txt`. Po zmianie hasła w panelu plik nie aktualizuje się automatycznie.
3. Kliknij nazwę wina. W sekcji **Dane produktu → Ogólne** ustaw cenę brutto w złotych, rocznik, zawartość alkoholu w procentach i pojemność w litrach. Wpisuj same liczby, np. `11,5` i `0,75`.
4. W zakładce **Magazyn** możesz ustawić dostępność lub włączyć śledzenie ilości i podać liczbę butelek. Początkowo każde z siedmiu win ma status „Na stanie” bez określonej liczby butelek.
5. Kliknij **Aktualizuj**, a następnie otwórz lub odśwież [sklep lokalny](http://127.0.0.1:18780/sklep.html#wina). Sprawdź również cenę na karcie wina i w koszyku.

Zachowaj istniejące kody SKU. Każdy z nich odpowiada nazwie pliku HTML i zdjęcia. Przykładowo `jablko_slodkie` i `jablko_wytrawne` to dwa osobne produkty. Nazwy, opisy i zdjęcia widoczne na stronie nadal pochodzą z plików projektu. Nowe wino wymaga również utworzenia karty na stronie i powiązania jej z katalogiem.

## Obsługa serwera

Polecenia uruchamiaj w głównym katalogu projektu.

| Polecenie PowerShell | Działanie |
| --- | --- |
| `.\backend\local.ps1 Start` | Uruchamia lokalny MySQL i PHP oraz sprawdza odpowiedź katalogu. |
| `.\backend\local.ps1 Status` | Pokazuje stan obu procesów Cydrowin. |
| `.\backend\local.ps1 Stop` | Zatrzymuje oba procesy. Dane pozostają na dysku. |
| `.\backend\local.ps1 Setup` | Instaluje środowisko i importuje brakujące wina. Istniejące rekordy są pomijane. |

Na nowym komputerze potrzebne są Windows, PowerShell, `curl.exe`, `tar.exe`, PHP z rozszerzeniami w folderze `ext` oraz MySQL z programami `mysqld.exe`, `mysql.exe` i `mysqladmin.exe` w PATH. Przy pierwszym uruchomieniu wykonaj `.\backend\local.ps1 Setup`. Pobierane pakiety mają przypięte wersje i sprawdzane sumy SHA-256. Po zmianie lokalnej wtyczki lub konfiguracji PHP wykonaj kolejno `Stop` i `Start`.

Katalog danych `%USERPROFILE%\AppData\Local\Cydrowin\Katalog` zawiera bazę MySQL, WordPressa, pliki multimedialne, logi i dane dostępowe. Nie publikuj go ani nie dodawaj do Git. Aby zachować zmiany przy przenoszeniu na inny komputer, wykonaj kopię tego katalogu przy zatrzymanym serwerze i przechowuj ją prywatnie.

## Co widzi klient

Strona działa pod adresem `127.0.0.1:18780`, a osobny proces MySQL nasłuchuje na `127.0.0.1:13316`. Oba są dostępne wyłącznie na lokalnym komputerze. Router PHP dołącza adres [katalogu JSON](http://127.0.0.1:18780/zaplecze/?rest_route=/cydrowin/v1/products) do skryptu koszyka. Otwieranie plików HTML bezpośrednio lub przez inny serwer statyczny pokazuje zapasowe dane z projektu i nie łączy się z bazą.

Katalog zwraca ceny w groszach. Ukryte i nieopublikowane wina są niedostępne. Jeśli stan spadnie poniżej wybranej liczby butelek, koszyk zachowa wybór i poprosi o korektę. Awaria katalogu wyłącza dodawanie i ukrywa niepotwierdzoną sumę. Koszyk nadal jest lokalny dla przeglądarki i nie rezerwuje stanu magazynowego.

Środowisko służy wyłącznie do pracy lokalnej. Składanie zamówień, płatności, wysyłka wiadomości, automatyczne aktualizacje i zadania cykliczne WordPressa są wyłączone. Z resetu hasła przez e-mail i zaplanowanych zmian cen nie należy korzystać w tej konfiguracji.
