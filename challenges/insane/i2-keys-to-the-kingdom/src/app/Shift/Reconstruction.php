<?php

namespace App\Shift;

use DomainException;

class Reconstruction
{
    public array $rows;
    public array $index = [];
    public array $collisions = [];
    private array $seen = [];

    public function __construct(private array $archive, string $snapshot, array $steps)
    {
        $this->rows = $archive['snapshots'][$snapshot]['rows'];
        foreach ($this->rows as $plate => $row) {
            $this->index[$row['address']] = $plate;
            $this->seen[$row['head']] = true;
        }
        foreach ($steps as $document) {
            $this->apply($document);
        }
    }

    public function apply(string $document): void
    {
        $entry = $this->archive['journal'][$document] ?? null;
        if (!$entry || isset($this->seen[$document])) {
            throw new DomainException('Выберите документ журнала, который ещё не применяли.');
        }
        $plate = $entry['plate'];
        if (($this->rows[$plate]['head'] ?? null) !== $entry['previous']) {
            throw new DomainException('Предыдущий акт не совпадает с записью в карточке.');
        }
        if ($entry['witness'] !== null && !isset($this->seen[$entry['witness']])) {
            throw new DomainException('Встречный акт ещё не зарегистрирован.');
        }
        $row = &$this->rows[$plate];
        $value = $entry['value'];
        switch ($entry['kind']) {
            case 'address':
                if (($this->index[$row['address']] ?? null) === $plate) {
                    unset($this->index[$row['address']]);
                }
                if (isset($this->index[$value]) && $this->index[$value] !== $plate) {
                    $this->collisions[] = $document;
                }
                $this->index[$value] = $plate;
                $row['address'] = $value;
                break;
            case 'keys':
                $row['keys'] += $value;
                break;
            case 'seal':
            case 'receipt':
                $row[$entry['kind']] = $value;
                break;
        }
        $row['head'] = $document;
        $this->seen[$document] = true;
    }

    public function reconcile(array $proposal): array
    {
        foreach ($this->archive['closing'] as $plate => $head) {
            if (($this->rows[$plate]['head'] ?? null) !== $head) {
                throw new DomainException('Ведомость не подписана. Журнал расходится с корешками смены.');
            }
        }
        if ($this->collisions !== [$proposal['incident'] ?? '']) {
            throw new DomainException('Указанный акт не объясняет потерю карточки при построении указателя.');
        }

        $corrected = [];
        $balance = array_fill_keys(array_keys($this->archive['inventory']), 0);
        foreach ($this->archive['receipts'] as $receipt => $holder) {
            $line = $proposal['receipts'][$receipt] ?? [];
            $plate = $line['plate'] ?? '';
            $address = $line['address'] ?? '';
            $row = $this->rows[$plate] ?? [];
            if (($row['receipt'] ?? null) !== $receipt || ($line['seal'] ?? '') !== $row['seal']) {
                throw new DomainException('Квитанция или пломба не совпадает с восстановленной карточкой.');
            }
            if ($address !== $this->archive['plan'][$plate] || isset($corrected[$address])) {
                throw new DomainException('План переезда не подтверждает распределение ячеек по залам.');
            }
            if ((string) $row['keys'] !== ($line['keys'] ?? '')) {
                throw new DomainException('Количество ключей по квитанции расходится с журналом передач.');
            }
            $balance[$address] += $row['keys'];
            $corrected[$address] = ['name' => $holder['name'], 'plate' => $plate,
                'seal' => $row['seal'], 'keys' => $row['keys']];
        }
        if ($balance !== $this->archive['inventory']) {
            throw new DomainException('Остаток ключей расходится с вечерней ведомостью.');
        }
        return $corrected;
    }
}
