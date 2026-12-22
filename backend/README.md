# Lokalny sklep Cydrowin

## Codzienna praca

1. Po ponownym uruchomieniu komputera otwórz PowerShell w katalogu projektu i wykonaj `.\backend\local.ps1 Start`.
2. Otwórz [Produkty w panelu WooCommerce](http://127.0.0.1:18780/zaplecze/wp-admin/edit.php?post_type=product). Login to `katalog`. Początkowe hasło znajduje się w pliku `%USERPROFILE%\AppData\Local\Cydrowin\Katalog\haslo-panelu.txt`. Po zmianie hasła w panelu plik nie aktualizuje się automatycznie.
3. Kliknij nazwę wina. W sekcji **Dane produktu → Ogólne** ustaw cenę brutto w złotych, rocznik, zawartość alkoholu w procentach i pojemność w litrach. Wpisuj same liczby, np. `11,5` i `0,75`.
4. W zakładce **Magazyn** możesz ustawić dostępność lub włączyć śledzenie ilości i podać liczbę butelek. Początkowo każde wino ma status „Na stanie” bez określonej liczby butelek.
5. Kliknij **Aktualizuj**, a następnie otwórz lub odśwież [sklep lokalny](http://127.0.0.1:18780/sklep.html#wina). Sprawdź również cenę na karcie wina i w koszyku.

Zachowaj istniejące kody SKU. W nazwach plików zastąp podkreślenia z kodu SKU myślnikami. Na przykład produkt o kodzie `jablko_slodkie` ma kartę `jablko-slodkie.html` i zdjęcie `assets/jablko-slodkie.png`. Nazwy, opisy i zdjęcia widoczne na stronie nadal pochodzą z plików projektu. Nowe wino wymaga również utworzenia karty na stronie i powiązania jej z katalogiem.

## Formularz kontaktowy

Umieść `contact.php` obok `index.html` na serwerze z PHP i działającą funkcją `mail()`. Serwer pocztowy musi zezwalać na wysyłkę z adresu `biuro@cydrowin.pl`. Wiadomości trafiają na ten sam adres. Pole `Reply-To` zawiera adres osoby, która wypełniła formularz.

Formularz działa niezależnie od WordPressa. Lokalny router obsługuje `/contact.php`, ale skrypt `local.ps1` nie instaluje serwera pocztowego. Na hostingu statycznym lub bez skonfigurowanej poczty formularz pokaże błąd i zachowa wpisaną treść. Po przyjęciu wiadomości przez usługę pocztową pojawi się potwierdzenie. Ostateczne doręczenie do skrzynki można sprawdzić w poczcie biura.

Polecenie `php backend/tests/contact.php` sprawdza poprawność danych, adresy i obsługę wyniku wysyłki bez połączenia z serwerem pocztowym.

## Jak przetestować zamówienie

1. W [sklepie lokalnym](http://127.0.0.1:18780/sklep.html#wina) otwórz kartę wina i dodaj je do koszyka. Kliknij **Przejdź do zamówienia**.
2. Kliknij **Wstaw dane testowe**. Przycisk uzupełni puste pola kontaktowe i dane dostawy. Dane formularza zostaną zapisane w lokalnej bazie WooCommerce. Nie podawaj danych klientów.
3. Wybierz sposób dostawy. Przy odbiorze osobistym wystarczą dane kontaktowe. Dla kuriera podaj adres w Polsce, a dla Paczkomatu przykładowy kod, np. `TEST01`.
4. Wybierz **Online w PayU Sandbox** albo **Przy odbiorze** i sprawdź koszt dostawy. Możesz jeszcze zmienić liczbę butelek za pomocą **Edytuj koszyk**.
5. Zaznacz wymagane potwierdzenia, kliknij **Złóż zamówienie testowe** i porównaj wyświetlony numer z listą w [WooCommerce → Zamówienia](http://127.0.0.1:18780/zaplecze/wp-admin/admin.php?page=wc-orders). Otwórz zamówienie ze statusem **Test lokalny**. Sprawdź produkty, dostawę, metodę płatności i kwotę.

Przy stawkach początkowych dwie butelki aronii kosztują 80 zł. Z kurierem DHL całość powinna wynieść 95 zł, a przy pobraniu 98 zł. Dla win o łącznej wartości od 1000 zł dostawa w symulacji jest bezpłatna również przy pobraniu. Obie metody płatności przy odbiorze osobistym są bez dopłaty.

Serwer ponownie sprawdza aktualne ceny, dostępność, liczbę butelek i kwotę z dostawą. Po zmianie ceny sprawdź nową kwotę przed ponownym wysłaniem. Jeśli połączenie się urwie, ponów próbę w tym samym formularzu bez zmiany danych. Ponowienie z tym samym identyfikatorem zwraca numer zapisanego zamówienia. Po przeładowaniu strony najpierw sprawdź listę w panelu.

## Płatność testowa PayU

Po zapisie zamówienia z płatnością online kliknij **Przejdź do PayU Sandbox**. Dopiero ten krok tworzy transakcję u operatora. Przy płatności za pobraniem zamówienie pozostaje w całości lokalne.

1. Sprawdź, czy PayU wyświetla napis **ŚRODOWISKO TESTOWE** i właściwą kwotę. Publiczny punkt testowy podaje odbiorcę `www.payu.pl`.
2. Wybierz **Przelew → mTransfer**. Jeśli formularz pyta o e-mail, podaj `test@example.invalid`. Nie używaj prawdziwej karty, kodów BLIK ani danych bankowych.
3. Przejdź do symulatora dostawcy, wybierz **Pozytywna autoryzacja** lub **Negatywna autoryzacja**, a następnie **Kontynuuj**. Po powrocie do sklepu poczekaj na potwierdzenie. Przy trwającym przetwarzaniu kliknij **Sprawdź status płatności**.
4. Odśwież szczegóły tego zamówienia w WooCommerce. Wynik znajdziesz pod nagłówkiem **PayU Sandbox** oraz w notatkach. Zamówienie nadal ma status **Test lokalny**.

Wtyczka korzysta z [publicznego punktu testowego PayU dla PLN](https://developers.payu.com/europe/pl/docs/testing/sandbox/). Przesyła kwotę, losowy identyfikator, opis testowy i adres powrotu do lokalnego sklepu. Dane kontaktowe z formularza oraz nazwy win nie trafiają do operatora. W tej samej karcie przeglądarka przechowuje identyfikator zamówienia, podsumowanie i klucz do sprawdzania płatności. Nie otwieraj adresu powrotnego na innym urządzeniu.

Serwer sprawdza zamówienie w [API PayU](https://developers.payu.com/europe/pl/api/) po powrocie z bramki lub na żądanie. Akceptuje status `COMPLETED` po sprawdzeniu obu identyfikatorów zamówienia, punktu płatności, kwoty i waluty. Po zamknięciu karty przed powrotem otwórz szczegóły zamówienia w WooCommerce i w działaniach zamówienia wybierz **Sprawdź płatność w PayU Sandbox**. Na publicznym hostingu potrzebne będą własne konto po weryfikacji operatora, oddzielne klucze i [podpisane powiadomienia PayU](https://developers.payu.com/europe/pl/docs/payment-flows/lifecycle/).

Polecenie `php backend/tests/payu.php` sprawdza obsługę statusów i odrzucanie niezgodnych odpowiedzi bez dostępu do sieci ani bazy danych.

### Zakres symulacji

Stawki z `dostawa.html` znajdują się w `DELIVERY` i `FREE_SHIPPING` w pliku `cydrowin-catalog.php` w groszach. Katalog przekazuje je formularzowi, a serwer stosuje je przy zapisie. Symulacja pomija wagę, rozmiar paczki i dopłatę za obsługę 18+. Kod Paczkomatu sprawdzamy tylko pod kątem formatu. Zamówienia testowe nie uruchamiają wysyłki e-maili ani połączeń z przewoźnikami.

Test nie uruchamia realizacji, wystawiania dokumentów, weryfikacji wieku odbiorcy ani zmian stanów magazynowych. Przed sprzedażą trzeba osobno ustalić warunki dostarczania alkoholu, obsługę płatności, weryfikację wieku, pakowanie i stawki dla różnych przesyłek. Nie przenoś lokalnych zamówień ani testowej wtyczki do produkcji.

## Dostawy wina przed uruchomieniem sprzedaży

Stan sprawdzenia na 12 grudnia 2026 r. Wybór metody w formularzu nie oznacza zawarcia umowy z przewoźnikiem. Najpierw potwierdź z prawnikiem model sprzedaży, zakres zezwolenia i zasady odbioru w punkcie.

| Wariant | Co sprawdzić przed wdrożeniem |
| --- | --- |
| Odbiór osobisty | Miejsce i chwila zawarcia umowy, punkt objęty zezwoleniem, godziny wydawania i kontrola odbiorcy. |
| DHL eCommerce | [Usługa doręczenia do osoby dorosłej, s. 7](https://www.dhl.com/content/dam/dhl/local/pl/dhl-ecommerce/documents/pdf/pl-ecommerce-charakterystyka-uslug.pdf#page=7) obejmuje sprawdzenie dokumentu, PIN-u i ocenę trzeźwości. Nadawca sprawdza miejsce dostawy. Ustal umowę obejmującą wino w szkle, dopłatę, łączenie usługi z pobraniem, ubezpieczenie, odmowę wydania i zwroty. |
| InPost | [Zasady dla klientów biznesowych, s. 24–27](https://inpost.pl/sites/default/files/docs/regulaminy/zasady-przygotowania-i-pakowania-przesylek-inpost-obowiazujacy-od-16032026-2346520.pdf#page=24) przewidują odrębną umowę na alkohol. Poproś o pisemne potwierdzenie sposobu doręczania i sprawdzania odbiorcy, limitów płynów oraz pakowania szkła. Zwykłego Paczkomatu nie planuj jako metody osobistego przekazania przesyłki. |

[Nowelizacja podpisana 11 grudnia 2026 r.](https://www.prezydent.pl/prawo/ustawy-zawetowane/siedem-ustaw-z-podpisem-prezydenta-dwie-zawetowane,132941) przewiduje od 1 czerwca 2027 r. szczególne warunki sprzedaży na odległość. Obejmują m.in. odpowiednie zezwolenie, potwierdzenie danych i daty urodzenia przez krajowy schemat identyfikacji elektronicznej, trwałe oznaczenie co najmniej 10% widocznej powierzchni przesyłki, dostawę po minimum 24 godzinach od zamówienia i bezpośrednie przekazanie odbiorcy. Sprawdź [tekst ustawy, art. 1 pkt 6 i art. 9](https://orka.sejm.gov.pl/proc10.nsf/ustawy/2007_u.htm) oraz aktualny stan prawny w dniu wdrożenia. Samo zaznaczenie pełnoletności w formularzu nie spełnia opisanej weryfikacji elektronicznej. Przed publikacją przejrzyj także regulamin, godziny sprzedaży i zasady promocji.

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

Środowisko służy wyłącznie do pracy lokalnej. Wtyczka `cydrowin-orders.php` przyjmuje testy z formularza pod adresem `http://127.0.0.1:18780`. Zwykła kasa WooCommerce, rzeczywiste płatności, wysyłka wiadomości przez WordPress, automatyczne aktualizacje i zadania cykliczne WordPressa są wyłączone. Z resetu hasła przez e-mail i zaplanowanych zmian cen nie należy korzystać w tej konfiguracji.
